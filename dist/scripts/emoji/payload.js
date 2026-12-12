/** Discord's application-emoji endpoint only accepts JSON with a base64 data URI. */ export function emojiUploadPayload(name, image, mime = 'image/png') {
    return {
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            name,
            image: `data:${mime};base64,${image.toString('base64')}`
        })
    };
}
