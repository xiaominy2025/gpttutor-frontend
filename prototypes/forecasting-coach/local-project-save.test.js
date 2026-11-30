import assert from "node:assert/strict";
import test from "node:test";
import { writeLocalProject } from "./local-project-save.js";

function file(name) {
  const writes = [];
  return { name, writes, async createWritable() {
    let next;
    return { async write(blob) { next = await blob.text(); }, async close() { writes.push(next); } };
  } };
}

test("first Save picks a file, Save overwrites it, and Save As becomes the new association", async () => {
  const first = file("first.json"), second = file("second.json");
  const download = () => assert.fail("Expected a native write");
  const save = (text, options) => writeLocalProject({ blob: new Blob([text]), name: "forecast.json", download, ...options });
  const initial = await save("first", { picker: async settings => {
    assert.equal(settings.suggestedName, "forecast.json");
    return first;
  } });
  await save("updated", { handle: initial.handle, picker: () => assert.fail("Unexpected picker") });
  const savedAs = await save("copy", { handle: initial.handle, saveAs: true, picker: async () => second });
  await save("copy updated", { handle: savedAs.handle });
  assert.deepEqual(first.writes, ["first", "updated"]);
  assert.deepEqual(second.writes, ["copy", "copy updated"]);
});

test("cancel, permission denial, incomplete writes and fallback are distinct", async () => {
  const blob = new Blob(["project"]);
  assert.equal(await writeLocalProject({ blob, picker: async () => { throw new DOMException("Canceled", "AbortError"); } }), null);
  await assert.rejects(writeLocalProject({ blob, handle: {
    async createWritable() { throw new DOMException("Denied", "NotAllowedError"); }
  } }), { name: "NotAllowedError" });
  let aborted = 0;
  await assert.rejects(writeLocalProject({ blob, handle: {
    async createWritable() { return { async write() {}, async close() { throw Error("Disk"); }, async abort() { aborted++; } }; }
  } }), /Disk/);
  assert.equal(aborted, 1);
  const fallback = await writeLocalProject({ blob, name: "project.json",
    download: (value, name) => { assert.equal(value, blob); assert.equal(name, "project.json"); } });
  assert.deepEqual(fallback, { name: "project.json", handle: null, downloaded: true });
});
