import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";

const text = z.string().min(1);
const measurement = z.object({
  accountKey: text.nullable(),
  observedAt: z.number().int().nonnegative().nullable(),
  usage: z.discriminatedUnion("status", [
    z.object({
      status: z.literal("ok"),
      planLabel: z.string().nullable(),
      windows: z.array(z.object({
        kind: z.literal("custom"),
        id: text,
        label: text,
        usedPercent: z.number().finite().nonnegative(),
        resetsAt: z.string().nullable(),
        model: z.string().nullable(),
        cost: z.null(),
      })),
    }),
    z.object({ status: z.literal("unauthenticated"), planLabel: z.null() }),
    z.object({ status: z.literal("error"), planLabel: z.null(), message: text }),
  ]),
});

export const LIST = "provider-usage.v1.listResources";
export const GET = "provider-usage.v1.getResource";

export const rpcContract = defineRpcContract({
  [LIST]: {
    input: z.object({}),
    output: z.object({ resources: z.array(z.object({ id: text, providerId: text, label: text, accountKey: text.nullable(), scope: z.object({ kind: z.literal("host"), hostId: text, hostName: text }) })) }),
    experimental_description: "Connected hosts with the Sharrowkin desktop app installed.",
  },
  [GET]: {
    input: z.object({ resourceId: text, refresh: z.boolean() }),
    output: measurement,
    experimental_description: "Per-model remaining limits read from the app's model menu.",
  },
});

export const hostContract = defineRpcContract({
  inventory: { input: z.object({}), output: z.object({ installed: z.boolean() }) },
  collect: { input: z.object({ refresh: z.boolean() }), output: measurement },
});
