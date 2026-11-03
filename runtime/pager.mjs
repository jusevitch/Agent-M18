import {validRoute,lexical,terminalIdentity} from './model.mjs';
export const PAGE_SIZE=15;
export const identity=terminalIdentity;
export class Pager {
  constructor(order=[]){this.order=order;this.items=[];this.page=0;this.revision=0;}
  update(items){
    const unique=new Map(items.filter(t=>validRoute(t.address)&&Number.isSafeInteger(t.created_ms)).map(t=>[identity(t),t]));
    this.items=[...unique.values()].sort((a,b)=>lexical(a.spaceName,b.spaceName)||
      lexical(a.terminalName??a.tabName??a.label,b.terminalName??b.tabName??b.label)||
      lexical(identity(a),identity(b))); 
    this.order=this.items.map(identity);
    this.page=Math.min(this.page,this.pages-1);this.revision++;
  }
  get pages(){return Math.max(1,Math.ceil(this.items.length/PAGE_SIZE));}
  get visible(){return this.items.slice(this.page*PAGE_SIZE,(this.page+1)*PAGE_SIZE);}
  move(delta){this.page=Math.max(0,Math.min(this.pages-1,this.page+delta));this.revision++;}
  at(slot){return Number.isInteger(slot)&&slot>=0&&slot<PAGE_SIZE?this.visible[slot]:undefined;}
}
