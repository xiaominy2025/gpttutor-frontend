export async function writeLocalProject({text,name,handle,saveAs,picker,download}) {
  const blob = new Blob([text],{type:'application/json'});
  if (!handle || saveAs) {
    if (!picker) {
      download(blob,name);
      return {name,handle:null,downloaded:true};
    }
    try {
      handle = await picker({suggestedName:name,types:[{description:'Scenario Analysis Coach project',
        accept:{'application/json':['.json']}}]});
    } catch (error) {
      if (error?.name==='AbortError') return null;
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
  return {name:handle.name,handle,downloaded:false};
}

export function downloadProject(blob,name) {
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
