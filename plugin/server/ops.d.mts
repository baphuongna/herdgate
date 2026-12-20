/** Every op a device may send to the publisher, in the order plugin/server/index.mjs branches on them. */
export declare const PUBLISHER_OPS: readonly string[];
/** Every reply op the publisher's modules send. */
export declare const PUBLISHER_REPLIES: readonly string[];
/** The ops refused to a `read` device. */
export declare const ACT_OPS: readonly string[];
export declare const isPublisherOp: (op: unknown) => boolean;
