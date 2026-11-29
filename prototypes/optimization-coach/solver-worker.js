import loadHighs from 'highs';
import wasmUrl from 'highs/runtime?url';
import { solveModel } from './solver.js';

const highs=loadHighs({locateFile:()=>wasmUrl});
self.onmessage=async({data:{id,model}})=>{
  try { self.postMessage({id,result:await solveModel(model,undefined,await highs)}); }
  catch(error) { self.postMessage({id,error:error.message}); }
};
