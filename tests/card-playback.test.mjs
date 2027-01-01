import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAnimationQueue} from '../src/components/cardPlayback.js';

test('visible illustrations serialize and completed entries do not restart on scroll',()=>{
 const q=createAnimationQueue(),seen=[];
 const a={visible:true,want:true,onActive:p=>seen.push(['a',p])},b={visible:true,want:true,onActive:p=>seen.push(['b',p])};
 q.add(a);q.add(b);assert(a.active&&!b.active);
 q.update(a,{want:false});assert(!a.active&&b.active);
 q.update(a,{visible:false});q.update(a,{visible:true});assert(!a.active&&b.active);
 assert.deepEqual(seen,[['a',true],['a',false],['b',true]]);
});
test('explicit replay preempts queued autoplay, then lets unfinished work resume',()=>{
 const q=createAnimationQueue();const a={visible:true,want:true,onActive:()=>{}},b={visible:true,want:false,onActive:()=>{}};q.add(a);q.add(b);q.request(b);assert(!a.active&&b.active);q.update(b,{want:false});assert(a.active&&!b.active);
});
test('modal/tab blocking releases the active slot and resumes without resetting intent',()=>{
 let blocked=false;const q=createAnimationQueue(()=>!blocked),a={visible:true,want:true,onActive:()=>{}};q.add(a);assert(a.active);blocked=true;q.refresh();assert(!a.active&&a.want);blocked=false;q.refresh();assert(a.active);
});
test('offscreen and unmounted entries cannot hold playback or survive route cleanup',()=>{
 const q=createAnimationQueue(),a={visible:true,want:true,onActive:()=>{}},b={visible:true,want:true,onActive:()=>{}};const removeA=q.add(a),removeB=q.add(b);q.update(a,{visible:false});assert(!a.active&&b.active);removeB();assert(!b.active);removeA();assert.equal(q.size,0);
});
