export interface NativeFlowButton { name: string; buttonParamsJson: string }
export type ButtonInput = NativeFlowButton
    | { text: string; id: string } | { text: string; url: string; merchantUrl?: string }
    | { text: string; call: string } | { text?: string; copy: string }
    | { text: string; sections: Section[] } | { name: string; params?: object; buttonParamsJson?: string }
export interface Row { id: string; title: string; description?: string; header?: string }
export interface Section { title?: string; highlightLabel?: string; rows: Row[] }
export interface Header { title?: string; subtitle?: string; image?: any; video?: any; document?: any; mimetype?: string; fileName?: string; imageMessage?: any; videoMessage?: any; documentMessage?: any; locationMessage?: any; jpegThumbnail?: any }
export interface InteractiveOptions { header?: Header; body?: string; footer?: string; buttons: ButtonInput[]; validate?: boolean; messageParams?: object; offer?: { text: string; url?: string; code?: string; expiration?: number }; bottomSheet?: { limit?: number; listTitle?: string; buttonTitle?: string }; autoHeader?: boolean }
export interface Built { message: any; additionalNodes: any[] }
export declare const btn: {
    raw(name: string, params?: object | string): NativeFlowButton
    reply(text: string, id: string, extra?: object): NativeFlowButton
    url(text: string, url: string, extra?: { merchantUrl?: string; params?: object }): NativeFlowButton
    call(text: string, phoneNumber: string): NativeFlowButton
    copy(text: string, code: string): NativeFlowButton
    list(title: string, sections: Section[]): NativeFlowButton
    reminder(text: string, id: string, params?: object): NativeFlowButton
    cancelReminder(text: string, id: string, params?: object): NativeFlowButton
    catalog(text: string, params?: object): NativeFlowButton
    reviewAndPay(params: object): NativeFlowButton
    paymentInfo(params: object): NativeFlowButton
    orderStatus(params: object): NativeFlowButton
    mpm(params: object): NativeFlowButton
}
export declare const build: {
    interactive(opts: InteractiveOptions): Built
    list(opts: { title?: string; body?: string; buttonText: string; footer?: string; sections: Section[] }): Built
    replyButtons(opts: { body?: string; footer?: string; header?: { title?: string }; buttons: { text: string; id: string }[] }): Built
    carousel(opts: { cards: { header?: Header; body?: string; footer?: string; buttons: ButtonInput[]; autoHeader?: boolean }[]; validate?: boolean; autoHeader?: boolean }): Built
}
export declare function bizNode(buttons: NativeFlowButton[]): any
export declare function normalizeButton(b: ButtonInput): NativeFlowButton
export declare function parseResponse(m: any): { type: string; id?: string; text?: string; name?: string; params?: any; title?: string } | undefined
export declare function createButtons(sock: any, defaults?: { prepareMedia?: (m: any) => Promise<any> }): {
    send(jid: string, opts: InteractiveOptions, options?: object): Promise<any>
    sendList(jid: string, opts: any, options?: object): Promise<any>
    sendReplyButtons(jid: string, opts: any, options?: object): Promise<any>
    sendCarousel(jid: string, opts: any, options?: object): Promise<any>
    parseResponse: typeof parseResponse
}
