import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AttachmentBuilder, SlashCommandBuilder } from 'discord.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { getBalance } from '../../db/repositories/economyRepo.js';
import { playSlots } from '../../services/gambling/gamblingService.js';
import { spinFrames } from '../../services/gambling/slots/animation.js';
import { parseBet } from '../../services/gambling/bets.js';
import { slotsCard, slotsSpinCard } from '../../ui/cards.js';
import { displayNameOf, gid, localeOf } from '../../core/cmdHelpers.js';
const SPIN_DELAYS_MS = [
    650,
    500,
    400
];
const SPIN_GIF = join(process.cwd(), 'assets', 'slots', 'spin.gif');
const SPIN_GIF_NAME = 'slots-spin.gif';
const SPIN_GIF_MS = 950;
const sleep = (ms)=>new Promise((resolve)=>setTimeout(resolve, ms));
let cachedGif;
function loadSpinGif() {
    cachedGif ??= readFile(SPIN_GIF);
    return cachedGif;
}
export default {
    data: new SlashCommandBuilder().setName('slots').setDescription('Spin the slot machine').addStringOption((o)=>o.setName('bet').setDescription('Bet amount, "all" or "half"').setRequired(true)),
    cooldownSeconds: 5,
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const config = await getConfig(guildId);
        const balance = await getBalance(guildId, interaction.user.id);
        const bet = parseBet(interaction.options.getString('bet', true), balance, config.economy);
        const { result, balance: after } = await playSlots(guildId, interaction.user.id, bet);
        const displayName = displayNameOf(interaction);
        const frames = spinFrames(result.reels);
        const finalCard = slotsCard({
            locale,
            result,
            bet,
            balance: after,
            displayName
        });
        const gif = await loadSpinGif().catch(()=>null);
        if (gif) {
            await interaction.editReply({
                ...slotsSpinCard({
                    locale,
                    bet,
                    displayName,
                    frame: 0,
                    gifUrl: `attachment://${SPIN_GIF_NAME}`
                }),
                files: [
                    new AttachmentBuilder(gif, {
                        name: SPIN_GIF_NAME
                    })
                ]
            });
            await sleep(SPIN_GIF_MS);
            await interaction.editReply({
                ...finalCard,
                attachments: []
            });
            return;
        }
        await interaction.editReply(slotsSpinCard({
            locale,
            reels: frames[0],
            bet,
            displayName,
            frame: 0
        }));
        for(let i = 1; i < frames.length; i++){
            await sleep(SPIN_DELAYS_MS[i - 1] ?? 400);
            await interaction.editReply(slotsSpinCard({
                locale,
                reels: frames[i],
                bet,
                displayName,
                frame: i
            }));
        }
        await sleep(SPIN_DELAYS_MS[frames.length - 1] ?? 400);
        await interaction.editReply(finalCard);
    }
};
