// Adapted from Optimization Coach local-project-save.js at de69247b.
export const projectFileTypes = [{ description: "Forecasting Coach project", accept: { "application/json": [".json"] } }];

export async function writeLocalProject({ blob, name, handle, saveAs, picker, download }) {
  if (!handle || saveAs) {
    if (!picker) {
      download(blob, name);
      return { name, handle: null, downloaded: true };
    }
    try {
      handle = await picker({ suggestedName: name, types: projectFileTypes });
    } catch (error) {
      if (error?.name === "AbortError") return null;
      throw error;
    }
  }
  const stream = await handle.createWritable();
  try {
    await stream.write(blob);
    await stream.close();
  } catch (error) {
    try { await stream.abort(); } catch { /* The browser may already have closed the stream. */ }
    throw error;
  }
  return { name: handle.name, handle, downloaded: false };
}
