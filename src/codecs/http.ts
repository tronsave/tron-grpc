import { bytesToHex } from '../utils/hex';

type Raw = Record<string, unknown>;

const INTERNAL_TX_KEYS = new Set(['hash', 'caller_address', 'transferTo_address', 'callValueInfo', 'note', 'rejected', 'extra']);
const CALL_VALUE_INFO_KEYS = new Set(['callValue', 'tokenId']);

const fail = (path: string, reason: string): never => {
    throw new TypeError(`internal_transactions: ${path} ${reason}`);
};

const asObject = (v: unknown, path: string): Raw =>
    v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Uint8Array) ? (v as Raw) : fail(path, 'is not an object');

const checkKeys = (o: Raw, allowed: Set<string>, path: string): void => {
    for (const key of Object.keys(o)) if (!allowed.has(key)) fail(`${path}.${key}`, 'is not a known field');
};

const bytesHex = (v: unknown, path: string): string => {
    if (v === undefined || v === null) return '';
    return v instanceof Uint8Array ? bytesToHex(v) : fail(path, 'is not bytes');
};

const int64 = (v: unknown, path: string): number => {
    if (v === undefined || v === null || v === '') return 0;
    const text = typeof v === 'number' || typeof v === 'string' ? String(v) : fail(path, 'is not an int64');
    if (!/^-?\d+$/.test(text)) fail(path, `is not an int64 (${text})`);
    const n = Number(text);
    return Number.isSafeInteger(n) ? n : fail(path, `is outside the safe integer range (${text})`);
};

const text = (v: unknown, path: string): string => {
    if (v === undefined || v === null) return '';
    return typeof v === 'string' ? v : fail(path, 'is not a string');
};

const toHttpCallValueInfo = (v: unknown, path: string): Raw => {
    const o = asObject(v, path);
    checkKeys(o, CALL_VALUE_INFO_KEYS, path);
    const out: Raw = {};
    const callValue = int64(o.callValue, `${path}.callValue`);
    if (callValue) out.callValue = callValue;
    const tokenId = text(o.tokenId, `${path}.tokenId`);
    if (tokenId) out.tokenId = tokenId;
    return out;
};

const toHttpInternalTransaction = (v: unknown, index: number): Raw => {
    const path = `[${index}]`;
    const o = asObject(v, path);
    checkKeys(o, INTERNAL_TX_KEYS, path);
    const out: Raw = {};
    const hash = bytesHex(o.hash, `${path}.hash`);
    if (hash) out.hash = hash;
    const caller = bytesHex(o.caller_address, `${path}.caller_address`);
    if (caller) out.caller_address = caller;
    const transferTo = bytesHex(o.transferTo_address, `${path}.transferTo_address`);
    if (transferTo) out.transferTo_address = transferTo;
    const infos = o.callValueInfo ?? [];
    if (!Array.isArray(infos)) fail(`${path}.callValueInfo`, 'is not an array');
    if ((infos as unknown[]).length) {
        out.callValueInfo = (infos as unknown[]).map((info, i) => toHttpCallValueInfo(info, `${path}.callValueInfo[${i}]`));
    }
    const note = bytesHex(o.note, `${path}.note`);
    if (note) out.note = note;
    if (o.rejected !== undefined && o.rejected !== null && typeof o.rejected !== 'boolean') fail(`${path}.rejected`, 'is not a boolean');
    if (o.rejected === true) out.rejected = true;
    const extra = text(o.extra, `${path}.extra`);
    if (extra) out.extra = extra;
    return out;
};

/**
 * Convert raw gRPC `internal_transactions` (as returned by `client.request`, bytes as
 * `Uint8Array`) into the JSON that java-tron's HTTP API returns for the same call with
 * `visible: false`: bytes as lowercase hex, int64 as numbers, and proto default values
 * left out. Throws a `TypeError` for any field or value it cannot reproduce exactly.
 */
export const toHttpInternalTransactions = (list: unknown): Raw[] => {
    if (list === undefined || list === null) return [];
    if (!Array.isArray(list)) throw new TypeError('internal_transactions: expected an array');
    return list.map(toHttpInternalTransaction);
};
