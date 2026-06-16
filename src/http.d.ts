// @ts-check

declare class HttpError extends Error {
    status?: number;
    responseText?: string;
}

declare interface Http {
    static setCsrfToken(token: string): void;
    static get(url: string): Promise<HttpResponse>;
    static post(url: string, body: Record<string, string>): Promise<HttpResponse>;
    static blob(url: string): Promise<HttpBlobResponse>;
    static text(url: string): Promise<HttpTextResponse>;
}

declare interface HttpResponse {
    data: any;
    ok: boolean;
    status: number;
}

declare interface HttpBlobResponse {
    blob: Blob;
    ok: boolean;
    status: number;
}

declare interface HttpTextResponse {
    text: string;
    ok: boolean;
    status: number;
}
