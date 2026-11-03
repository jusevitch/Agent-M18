// Pi 0.87.1 lifecycle adapter. No sockets, subprocesses, output parsing or prompt data.
export function installReporting(pi, emit) {
  let active=false, base='idle', prompts=0, outcome=null;
  const publish=()=>{if(active)emit(prompts?'blocked':base);};
  pi.on('session_start',(_event,ctx)=>{
    active=ctx.mode==='tui';base='idle';prompts=0;outcome=null;publish();
  });
  pi.on('agent_start',()=>{base='working';outcome=null;publish();});
  // This boundary can still request continuation. Do not display done here.
  pi.on('agent_before_settle',event=>{outcome=event.outcome;});
  // Cancellation may skip before_settle; only a structured aborted message is evidence.
  pi.on('message_end',event=>{
    if(event.message?.role==='assistant' && event.message.stopReason==='aborted')outcome='aborted';
  });
  pi.on('agent_settled',()=>{
    base=({completed:'done',error:'error',aborted:'idle'})[outcome]||'clear';publish();
  });
  pi.on('ui_prompt_start',()=>{prompts++;publish();});
  pi.on('ui_prompt_end',()=>{prompts=Math.max(0,prompts-1);publish();});
  pi.on('session_shutdown',()=>{if(active)emit('clear');active=false;});
}

export function osc(state) {
  if(!['idle','working','done','blocked','error','clear'].includes(state))throw new Error('Invalid state');
  return `\x1b]7501;state=${state}:app=pi:title=UGk=${state==='blocked'?':kind=question':''}\x1b\\`;
}
