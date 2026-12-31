// A write can finish and the reply still never arrive. These never say the write failed.
export const unconfirmed = {
  save: "Could not confirm the save. Check My submissions before retrying.",
  archive: "Could not confirm the archive. Reload to check.",
  approval: "Could not confirm the approval. Reload to check.",
  rejection: "Could not confirm the rejection. Reload to check.",
};
