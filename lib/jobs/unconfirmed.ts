// A write can finish and the reply still never arrive. These never say the write failed.
export const unconfirmed = {
  save: "Could not confirm the save. Check My submissions before retrying.",
  // The closed jobs list has nothing typed. The archive form keeps a note, so it uses archiveNote.
  archive: "Could not confirm the archive. Reload to check.",
  archiveNote: "Could not confirm the archive. Copy your text, then reload to check.",
  approval: "Could not confirm the approval. Reload to check.",
  rejection: "Could not confirm the rejection. Copy your text, then reload to check.",
};
