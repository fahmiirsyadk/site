export const taggedImpl = (tag) => (fields) => ({ _tag: tag, ...fields });
