'use strict'
const test = require('node:test')
const assert = require('node:assert')
const { btn, build, parseResponse, createButtons } = require('../lib')

test('quick reply -> mixed v9', () => {
    const b = build.interactive({ body: 'hi', buttons: [btn.reply('Yes', 'yes'), { text: 'No', id: 'no' }] })
    assert.equal(b.additionalNodes[0].content[0].content[0].attrs.v, '9')
    assert.equal(b.additionalNodes[0].content[0].content[0].attrs.name, 'mixed')
    assert.equal(JSON.parse(b.message.interactiveMessage.nativeFlowMessage.buttons[0].buttonParamsJson).id, 'yes')
})

test('cta_url+copy -> mixed v9', () => {
    const b = build.interactive({ body: 'hi', buttons: [btn.url('Open', 'https://example.com'), btn.copy('Copy','CODE1')] })
    assert.deepEqual(b.additionalNodes[0].content[0].content[0].attrs, { v: '9', name: 'mixed' })
})

test('grouping rule enforced', () => {
    assert.throws(() => build.interactive({ buttons: [btn.reply('a', 'a'), btn.url('b', 'https://x.co')] }), /grouping/)
    assert.throws(() => build.interactive({ buttons: Array.from({ length: 4 }, (_, i) => btn.url('u' + i, 'https://x.co')) }), /grouping/)
})

test('list + single_select + carousel build', () => {
    const sections = [{ title: 'S', rows: [{ id: '1', title: 'One' }] }]
    assert.equal(build.list({ buttonText: 'Pick', sections }).message.listMessage.sections[0].rows[0].rowId, '1')
    assert.equal(btn.list('Pick', sections).name, 'single_select')
    const c = build.carousel({ cards: [{ header: { title: 'T', imageMessage: {} }, body: 'b', buttons: [btn.reply('Y', 'y')] }] })
    assert.equal(c.message.interactiveMessage.carouselMessage.cards.length, 1)
})

test('parseResponse + send via relayMessage', async () => {
    assert.deepEqual(
        parseResponse({ message: { interactiveResponseMessage: { body: { text: 'Yes' }, nativeFlowResponseMessage: { name: 'quick_reply', paramsJson: '{"id":"yes"}' } } } }),
        { type: 'native_flow', name: 'quick_reply', params: { id: 'yes' }, id: 'yes', text: 'Yes' })
    let sent
    const buttons = createButtons({ relayMessage: async (jid, msg, opts) => { sent = { jid, msg, opts } } })
    await buttons.send('123@s.whatsapp.net', { body: 'hi', autoHeader: false, buttons: [btn.copy('Copy', 'CODE1')] })
    assert.equal(sent.opts.additionalNodes[0].tag, 'biz')
    // cta_copy without media header is web-only: auto document header via prepareMedia
    const withPrep = createButtons(
        { relayMessage: async (jid, msg, opts) => { sent = { jid, msg, opts } } },
        { prepareMedia: async media => ({ documentMessage: { fileName: media.fileName, mimetype: media.mimetype } }) })
    await withPrep.send('123@s.whatsapp.net', { body: 'hi', buttons: [btn.url('Open', 'https://example.com'), btn.copy('Copy', 'CODE1')] })
    assert.equal(sent.msg.interactiveMessage.header.documentMessage.fileName, 'CODE1.pdf')
    assert.equal(sent.msg.interactiveMessage.header.hasMediaAttachment, true)
    await assert.rejects(
        buttons.send('123@s.whatsapp.net', { body: 'hi', buttons: [btn.copy('Copy', 'CODE1')] }),
        /media header/)
})

test('carousel cta_copy gets media header', async () => {
    let sent
    const buttons = createButtons(
        { relayMessage: async (jid, msg) => { sent = msg } },
        { prepareMedia: async media => ({ documentMessage: { fileName: media.fileName, mimetype: media.mimetype } }) })
    await buttons.sendCarousel('123@s.whatsapp.net', { cards: [{ body: 'b', buttons: [btn.copy('Copy', 'CARD1')] }] })
    const card = sent.interactiveMessage.carouselMessage.cards[0]
    assert.equal(card.header.documentMessage.fileName, 'CARD1.pdf')
    assert.equal(card.header.hasMediaAttachment, true)
})
