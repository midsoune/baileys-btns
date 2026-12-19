'use strict'

/**
 * baileys-btns — interactive buttons, lists and carousels for Baileys.
 * Zero dependencies, readable code, works with any Baileys socket that
 * exposes relayMessage(jid, message, options) (mbaileys and الأصلي alike).
 */

// Only these special flows use a named native_flow node (v=2, hosted biz).
// Everything else (quick_reply, single_select, cta_url, cta_copy, cta_call,
// reminder...) must use mixed v=9 (live-tested 2026-12-19, BTN-2).
// Note: cta_copy without a media header does not render on phone at all
// (web only) — createButtons auto-adds an empty document header for it.
const FLOW_BY_BUTTON = {
    mpm: 'mpm',
    cta_catalog: 'cta_catalog',
    catalog_message: 'cta_catalog',
    call_permission_request: 'call_permission_request',
    wa_payment_transaction_details: 'wa_payment_transaction_details',
    automated_greeting_message_view_catalog: 'automated_greeting_message_view_catalog',
    form_message: 'form_message',
    payment_key_info: 'payment_key_info'
}

const req = (v, name) => {
    if (v === undefined || v === null || v === '') throw new TypeError(`${name} is required`)
    return v
}
const raw = (name, params = {}) => {
    req(name, 'button name')
    if (name === 'send_location') throw new TypeError('send_location does not render on phone or web; removed')
    return { name, buttonParamsJson: typeof params === 'string' ? params : JSON.stringify(params) }
}

/** Typed button builders. Each returns { name, buttonParamsJson }. */
const btn = {
    raw,
    reply: (text, id, extra = {}) => raw('quick_reply', { display_text: req(text, 'text'), id: req(id, 'id'), ...extra }),
    url: (text, url, extra = {}) => raw('cta_url', { display_text: req(text, 'text'), url: req(url, 'url'), merchant_url: extra.merchantUrl || url, ...extra.params }),
    call: (text, phoneNumber) => raw('cta_call', { display_text: req(text, 'text'), phone_number: req(phoneNumber, 'phoneNumber') }),
    copy: (text, code, id) => raw('cta_copy', { display_text: text || 'Copy', id: id ?? String(code), copy_code: String(req(code, 'code')) }),
    list: (title, sections) => {
        if (!Array.isArray(sections) || !sections.some(s => s.rows?.length)) throw new TypeError('list button needs sections with rows')
        return raw('single_select', {
            title: req(title, 'title'),
            sections: sections.map(s => ({
                title: s.title,
                ...(s.highlightLabel ? { highlight_label: s.highlightLabel } : {}),
                rows: s.rows.map(r => ({ header: r.header ?? '', title: req(r.title, 'row.title'), description: r.description ?? '', id: req(r.id, 'row.id') }))
            }))
        })
    },
    reminder: (text, id, params = {}) => raw('cta_reminder', { display_text: req(text, 'text'), id: req(id, 'id'), ...params }),
    cancelReminder: (text, id, params = {}) => raw('cta_cancel_reminder', { display_text: req(text, 'text'), id: req(id, 'id'), ...params }),
    catalog: (text, params = {}) => raw('cta_catalog', { display_text: req(text, 'text'), ...params }),
    // Business / payment flows: params are server-validated, passed through as-is.
    reviewAndPay: params => raw('review_and_pay', params),
    paymentInfo: params => raw('payment_info', params),
    orderStatus: params => raw('order_status', params),
    mpm: params => raw('mpm', params)
}

/** Accept shorthand {text,id} / {text,url} / {text,call} / {text,copy} / {text,sections} too. */
const normalizeButton = b => {
    if (b?.name) return raw(b.name, b.buttonParamsJson ?? b.params ?? {})
    if (b?.sections) return btn.list(b.text || b.title, b.sections)
    if (b?.copy != null) return btn.copy(b.text, b.copy)
    if (b?.url) return btn.url(b.text, b.url, b)
    if (b?.call) return btn.call(b.text, b.call)
    if (b?.id != null) return btn.reply(b.text, b.id)
    throw new TypeError('unsupported button shape')
}

const flowName = buttons => {
    const first = buttons[0]?.name
    return (first && Object.prototype.hasOwnProperty.call(FLOW_BY_BUTTON, first)) ? FLOW_BY_BUTTON[first] : 'mixed'
}

/** The <biz> node WhatsApp requires; mixed flow is v=9, named flows v=2. */
const bizNode = buttons => {
    const name = flowName(buttons)
    const interactive = {
        tag: 'interactive',
        attrs: { type: 'native_flow', v: '1' },
        content: [{ tag: 'native_flow', attrs: { v: name === 'mixed' ? '9' : '2', name } }]
    }
    if (name === 'mixed') return { tag: 'biz', attrs: {}, content: [interactive] }
    return hostedBizNode(interactive)
}

const hostedBizNode = child => ({
    tag: 'biz',
    attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: String(Math.floor(Date.now() / 1000)) },
    content: [child, { tag: 'quality_control', attrs: { source_type: 'third_party' } }]
})

const checkGrouping = buttons => {
    const qr = buttons[0]?.name === 'quick_reply'
    const max = qr ? 10 : 3
    if (buttons.some(b => (b.name === 'quick_reply') !== qr) || buttons.length > max) {
        throw new TypeError(`WhatsApp grouping: quick replies only (max 10) or CTA only (max 3); got ${buttons.length} mixed/over`)
    }
}

const buildHeader = header => {
    if (!header) return undefined
    const mediaKeys = ['imageMessage', 'videoMessage', 'documentMessage', 'locationMessage'].filter(k => header[k])
    if (mediaKeys.length > 1) throw new TypeError('header takes only one media')
    const out = { title: header.title, subtitle: header.subtitle, hasMediaAttachment: mediaKeys.length === 1 }
    for (const k of mediaKeys) out[k] = header[k]
    if (header.jpegThumbnail) out.jpegThumbnail = header.jpegThumbnail
    return out
}

const messageParams = opts => {
    const p = { ...(opts.messageParams || {}) }
    if (opts.offer) p.limited_time_offer = { text: opts.offer.text, url: opts.offer.url || '', copy_code: opts.offer.code, expiration_time: opts.offer.expiration }
    if (opts.bottomSheet) p.bottom_sheet = { in_thread_buttons_limit: opts.bottomSheet.limit ?? 1, list_title: opts.bottomSheet.listTitle, button_title: opts.bottomSheet.buttonTitle }
    return JSON.stringify(p)
}

/** Pure builders: return { message, additionalNodes } without sending. */
const build = {
    interactive(opts = {}) {
        const buttons = (opts.buttons || []).map(normalizeButton)
        if (!buttons.length) throw new TypeError('buttons must not be empty')
        if (opts.validate !== false) checkGrouping(buttons)
        const interactiveMessage = {
            ...(opts.header ? { header: buildHeader(opts.header) } : {}),
            ...(opts.body !== undefined ? { body: { text: opts.body } } : {}),
            ...(opts.footer !== undefined ? { footer: { text: opts.footer } } : {}),
            nativeFlowMessage: { buttons, messageParamsJson: messageParams(opts), messageVersion: 1 }
        }
        return { message: { interactiveMessage }, additionalNodes: [bizNode(buttons)] }
    },
    list(opts = {}) {
        if (!opts.sections?.some(s => s.rows?.length)) throw new TypeError('list needs sections with rows')
        const listMessage = {
            title: opts.title, description: opts.body, buttonText: req(opts.buttonText, 'buttonText'),
            footerText: opts.footer, listType: 1,
            sections: opts.sections.map(s => ({ title: s.title, rows: s.rows.map(r => ({ rowId: req(r.id ?? r.rowId, 'row.id'), title: r.title, description: r.description })) }))
        }
        return { message: { listMessage }, additionalNodes: [hostedBizNode({ tag: 'list', attrs: { type: 'product_list', v: '2' } })] }
    },
    replyButtons(opts = {}) {
        if (!opts.buttons?.length) throw new TypeError('buttons must not be empty')
        const buttonsMessage = {
            contentText: opts.body, footerText: opts.footer, headerType: opts.header?.title ? 1 : 0,
            ...(opts.header?.title ? { text: opts.header.title } : {}),
            buttons: opts.buttons.map(b => ({ buttonId: req(b.id, 'button.id'), buttonText: { displayText: req(b.text, 'button.text') }, type: 1 }))
        }
        return { message: { buttonsMessage }, additionalNodes: [hostedBizNode({ tag: 'interactive', attrs: { type: 'native_flow', v: '1' }, content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] })] }
    },
    carousel(opts = {}) {
        if (!opts.cards?.length) throw new TypeError('carousel needs cards')
        const cards = opts.cards.map(card => {
            const buttons = (card.buttons || []).map(normalizeButton)
            if (opts.validate !== false && buttons.length) checkGrouping(buttons)
            return {
                header: buildHeader(card.header),
                ...(card.body !== undefined ? { body: { text: card.body } } : {}),
                ...(card.footer !== undefined ? { footer: { text: card.footer } } : {}),
                nativeFlowMessage: { buttons, messageVersion: 1 }
            }
        })
        const all = cards.flatMap(c => c.nativeFlowMessage.buttons)
        return { message: { interactiveMessage: { carouselMessage: { cards, messageVersion: 1 } } }, additionalNodes: [bizNode(all)] }
    }
}

const unwrap = m => {
    let c = m?.message ?? m
    for (let i = 0; i < 5 && c; i++) {
        const inner = c.ephemeralMessage || c.viewOnceMessage || c.viewOnceMessageV2 || c.deviceSentMessage
        if (!inner?.message) break
        c = inner.message
    }
    return c
}

/** Parse a tap on buttons/list/native-flow. Returns undefined for other messages. */
const parseResponse = m => {
    const c = unwrap(m)
    if (!c) return undefined
    if (c.buttonsResponseMessage) return { type: 'buttons', id: c.buttonsResponseMessage.selectedButtonId ?? '', text: c.buttonsResponseMessage.selectedDisplayText ?? '' }
    if (c.listResponseMessage) return { type: 'list', id: c.listResponseMessage.singleSelectReply?.selectedRowId ?? '', title: c.listResponseMessage.title ?? '' }
    if (c.templateButtonReplyMessage) return { type: 'template', id: c.templateButtonReplyMessage.selectedId ?? '', text: c.templateButtonReplyMessage.selectedDisplayText ?? '' }
    if (c.interactiveResponseMessage) {
        const flow = c.interactiveResponseMessage.nativeFlowResponseMessage
        let params
        try { params = flow?.paramsJson ? JSON.parse(flow.paramsJson) : undefined } catch { params = undefined }
        return { type: 'native_flow', name: flow?.name ?? '', params, id: params?.id, text: c.interactiveResponseMessage.body?.text ?? '' }
    }
    return undefined
}

/**
 * Bind to a socket once:
 *   const buttons = createButtons(sock)
 *   await buttons.send(jid, { body, buttons: [btn.reply('Yes','yes')] })
 * Media headers: pass prebuilt header.imageMessage etc., or give
 * createButtons(sock, { prepareMedia }) where prepareMedia({image}) -> {imageMessage}.
 */
const createButtons = (sock, defaults = {}) => {
    if (!sock?.relayMessage) throw new TypeError('socket with relayMessage is required')
    const sendBuilt = (jid, built, options = {}) =>
        sock.relayMessage(jid, built.message, { ...options, additionalNodes: [...(options.additionalNodes || []), ...built.additionalNodes] })
    const withMedia = async opts => {
        if (!opts.header || !defaults.prepareMedia) return opts
        const h = { ...opts.header }
        for (const kind of ['image', 'video', 'document']) {
            if (h[kind]) { Object.assign(h, await defaults.prepareMedia({ [kind]: h[kind], mimetype: h.mimetype, fileName: h.fileName })); delete h[kind] }
        }
        return { ...opts, header: h }
    }
    const withCopyHeader = async opts => {
        const buttons = (opts.buttons || []).map(normalizeButton)
        const copy = buttons.find(b => b.name === 'cta_copy')
        const h = opts.header || {}
        const hasMedia = ['image', 'video', 'document', 'location', 'imageMessage', 'videoMessage', 'documentMessage', 'locationMessage'].some(k => h[k])
        if (!copy || hasMedia || opts.autoHeader === false) return opts
        if (!defaults.prepareMedia) {
            throw new TypeError('cta_copy needs a media header to render on phone: pass header:{image|document|...} or createButtons(sock,{prepareMedia}), or autoHeader:false to send anyway (web only)')
        }
        let code = 'copy'
        try { code = JSON.parse(copy.buttonParamsJson).copy_code || code } catch {}
        return { ...opts, header: { ...h, document: Buffer.alloc(0), mimetype: 'application/pdf', fileName: `${code}.pdf` } }
    }
    return {
        send: async (jid, opts, options) => sendBuilt(jid, build.interactive(await withMedia(await withCopyHeader(opts))), options),
        sendList: (jid, opts, options) => sendBuilt(jid, build.list(opts), options),
        sendReplyButtons: (jid, opts, options) => sendBuilt(jid, build.replyButtons(opts), options),
        sendCarousel: async (jid, opts, options) => {
            const cards = await Promise.all(opts.cards.map(async c => {
                const card = await withCopyHeader({ ...c, autoHeader: c.autoHeader ?? opts.autoHeader })
                return { ...card, header: (await withMedia({ header: card.header })).header }
            }))
            return sendBuilt(jid, build.carousel({ ...opts, cards }), options)
        },
        parseResponse
    }
}

module.exports = { btn, build, bizNode, normalizeButton, parseResponse, createButtons }
