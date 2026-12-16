/**
 * Capture the golden fixture for `toHttpInternalTransactions`.
 *
 * Sends the same read-only TriggerConstantContract call to java-tron over gRPC
 * and over HTTP `/wallet/triggerconstantcontract`, and keeps both
 * `internal_transactions` lists. Nothing is signed or broadcast.
 *
 * Usage: npx tsx scripts/capture-internal-tx-golden.ts > test/fixtures/internal-tx-nile.json
 */
import { TronGrpcClient, TRON_NETWORKS, toBytes } from '../src';

type Body = { owner_address: string; contract_address: string; data: string; call_value?: number };

const CASES: Record<string, { sourceTx: string; body: Body }> = {
    call_value_transfer: {
        sourceTx: '283f2ab649d3440262e7e4885af21cbb6220aa04bffa5017ebf7b24553f390ae',
        body: {
            owner_address: '4107dd28a59b57ce72b0ba2874a94beff77f9b69e6',
            contract_address: '4177c3cc8c998d5575cf12e15743b4ad3139139656',
            data: '1cc2c911000000000000000000000000ee4296845e85afd540eb2ba9d6c30f2c4ebcc5f20000000000000000000000000000000000000000000000055005f0c614480000',
            call_value: 13274,
        },
    },
    reverted_rejected: {
        sourceTx: 'b50357554f896f117a6aba44fbebda3f32b14ed9da618733ac9d7c060baf337b',
        body: {
            owner_address: '41df23a6e1334f87b0ce57382e4cd7d196c4142fd7',
            contract_address: '41d35cb5260fed9ce13a16e9f93a4c142bd4314310',
            data: 'fff6cae9',
        },
    },
};

const encode = (v: unknown): unknown => {
    if (v instanceof Uint8Array) return { $bytes: Buffer.from(v).toString('hex') };
    if (Array.isArray(v)) return v.map(encode);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)]));
    return v;
};

const main = async (): Promise<void> => {
    const network = TRON_NETWORKS.nile;
    const client = new TronGrpcClient(network.grpcHost);
    const cases: Record<string, unknown> = {};
    try {
        for (const [name, { sourceTx, body }] of Object.entries(CASES)) {
            const request: Record<string, unknown> = {
                owner_address: toBytes(body.owner_address),
                contract_address: toBytes(body.contract_address),
                data: toBytes(body.data),
            };
            if (body.call_value) request.call_value = String(body.call_value);
            const raw = await client.request<Record<string, unknown>>('TriggerConstantContract', request);
            const res = await fetch(`${network.fullHost}/wallet/triggerconstantcontract`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(body),
            });
            const http = (await res.json()) as Record<string, unknown>;
            cases[name] = {
                sourceTx,
                body,
                raw: encode(raw.internal_transactions),
                http: http.internal_transactions ?? [],
            };
        }
    } finally {
        client.close();
    }
    const fixture = {
        capturedAt: new Date().toISOString(),
        node: `${network.grpcHost} vs ${network.fullHost}`,
        note: 'raw = TransactionExtention.internal_transactions from gRPC TriggerConstantContract (bytes as {$bytes}); http = internal_transactions from /wallet/triggerconstantcontract with the same body. hash depends on the per-call txID, so it differs between the two calls.',
        cases,
    };
    process.stdout.write(`${JSON.stringify(fixture, null, 2)}\n`);
};

main().catch(error => {
    console.error(error);
    process.exit(1);
});
