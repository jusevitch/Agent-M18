import {setTimeout as sleep} from 'node:timers/promises';

// Return false only on a real deadline. A stale intent never surfaces as failure.
export async function waitForPane(probe, current, {
  now=()=>performance.now(), pause=sleep, maxMs=2600, intervalMs=150,
  attemptMs=850, signal,
}={}){
  const live=()=>!signal?.aborted&&current(), end=now()+maxMs;
  while(live()&&now()<end){
    try{
      const found=await probe(Math.max(1,Math.ceil(Math.min(end-now(),attemptMs))),signal);
      if(!live())return null;
      if(found&&now()<=end)return true;
    }catch{if(!live())return null;}
    if(now()>=end)break;
    try{await pause(Math.min(intervalMs,end-now()),undefined,{signal});}
    catch(error){if(signal?.aborted)return null;throw error;}
  }
  return live()?false:null;
}
