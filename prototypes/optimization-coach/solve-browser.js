let worker;
let sequence=0;
const pending=new Map();

function getWorker() {
  if (worker) return worker;
  const next=new Worker(new URL('./solver-worker.js',import.meta.url),{type:'module'});
  next.onmessage=({data})=>{
    const task=pending.get(data.id);
    if (!task) return;
    pending.delete(data.id);
    if (data.error) task.reject(Error(data.error));
    else task.resolve(data.result);
  };
  next.onerror=()=>{
    next.terminate();
    worker=undefined;
    for (const task of pending.values()) task.reject(Error('The optimization solver could not start.'));
    pending.clear();
  };
  worker=next;
  return worker;
}

export function solveModel(model) {
  return new Promise((resolve,reject)=>{
    const active=getWorker();
    const id=++sequence;
    pending.set(id,{resolve,reject});
    try { active.postMessage({id,model}); }
    catch (error) { pending.delete(id); reject(error); }
  });
}
