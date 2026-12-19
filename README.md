# baileys-btns

Interactive buttons, lists and carousels for Baileys (mbaileys or الأصلي).
Readable code, zero dependencies — no obfuscation, no eval, nothing phones home.
It only needs a socket with `relayMessage`; it builds the proto content plus the
`<biz>` node WhatsApp requires (`mixed` flow = `v="9"` for reply/CTA/list buttons; only special flows like `mpm`/`cta_catalog` use named `v="2"`).

## Install

```bash
npm install baileys-btns
```

## Quick start

**مثال: أزرار الرد السريع**

```js
const { createButtons, btn } = require('baileys-btns')
const buttons = createButtons(sock)

await buttons.send(jid, {
    body: 'Choose one',
    footer: 'baileys-btns',
    buttons: [btn.reply('Yes', 'yes'), btn.reply('No', 'no')]
})
```

**مثال: روابط ونسخ واتصال (CTA، حتى 3)**

```js
const { prepareWAMessageMedia } = require('mbaileys') // or @whiskeysockets/baileys
const mediaButtons = createButtons(sock, {
    prepareMedia: media => prepareWAMessageMedia(media, { upload: sock.waUploadToServer })
})

await mediaButtons.send(jid, {
    body: 'Links',
    buttons: [
        btn.url('Open site', 'https://example.com'),
        btn.copy('Copy code', 'CODE123'),
        btn.call('Call us', '+212600000000')
    ]
})
```

**مثال: قائمة داخل زر (single_select)**

```js
await buttons.send(jid, {
    body: 'Menu',
    buttons: [btn.list('Pick', [
        { title: 'Section', rows: [{ id: 'a', title: 'Option A', description: 'first' }] }
    ])]
})
```

**مثال: رسالة قائمة (listMessage)**

```js
await buttons.sendList(jid, {
    title: 'Menu', body: 'Pick one', buttonText: 'Open',
    sections: [{ title: 'S', rows: [{ id: 'a', title: 'Option A' }] }]
})
```

**مثال: قراءة الضغطة**

```js
sock.ev.on('messages.upsert', ({ messages }) => {
    const res = buttons.parseResponse(messages[0])
    if (res) console.log(res.type, res.id, res.text)
})
```

## Button types

`btn.reply` · `btn.url` · `btn.call` · `btn.copy` · `btn.list` (single_select) ·
`btn.reminder` · `btn.cancelReminder` · `btn.catalog` ·
`btn.reviewAndPay` · `btn.paymentInfo` · `btn.orderStatus` · `btn.mpm` ·
`btn.raw(name, params)` for any other native-flow name.

Shorthand also works: `{ text, id }`, `{ text, url }`, `{ text, call }`,
`{ text, copy }`, `{ text, sections }`.

Rules enforced before sending: quick replies only (max 10) **or** CTA only
(max 3) — mixing them is why buttons silently don't render.
`send_location` and template buttons are intentionally absent: they do not
render on phone or web.

## Headers / media / carousel

Pass a prebuilt `header: { title, subtitle, imageMessage }`, or give
`createButtons(sock, { prepareMedia })` and use `header: { image: { url } }`.

> **cta_copy needs a media header to render on phone** (without one it is
> web-only, live-tested). If you pass `prepareMedia`, an empty document
> header is added automatically when a copy button has no media header;
> pass `autoHeader: false` to send without one anyway.
`buttons.sendCarousel(jid, { cards: [{ header, body, buttons }] })` for cards.
Pure builders (`build.interactive/list/replyButtons/carousel`) return
`{ message, additionalNodes }` if you want to relay yourself.

## License

MIT

> Note: `single_select` (btn.list) renders on phone only, not WhatsApp Web/PC. Use `sendList` (listMessage) when it must show on PC too.
