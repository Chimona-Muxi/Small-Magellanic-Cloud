
export class ProofStepper {
  static running=null;
  static delay=900;
  static stop(){this.running?.pause();}
  constructor(root,unit,onChange){
    this.root=root;
    this.unit=unit;
    this.onChange=onChange;
    this.index=0;
    this.expanded=false;
    this.frames=[...root.querySelectorAll(".frame")];
    this.buttons=Object.fromEntries([...root.querySelectorAll("[data-action]")].map(b=>[b.dataset.action,b]));
    this.refresh();
  }
  refresh(){
    const {index,expanded,frames,buttons}=this;
    this.root.dataset.index=index;
    this.root.classList.toggle("expanded",expanded);
    frames.forEach((f,i)=>f.setAttribute("aria-hidden",String(!expanded&&i!==index)));
    buttons.prev.disabled=expanded||index===0;
    buttons.next.disabled=buttons.last.disabled=buttons.play.disabled=expanded||index===frames.length-1;
    buttons.full.textContent=expanded?"收起":"完整推导";
    buttons.full.setAttribute("aria-expanded",expanded);
    this.root.querySelector(".source").hidden=!expanded;
    this.onChange?.(this);
  }
  pause(){
    clearInterval(this.timer);
    if(ProofStepper.running===this)ProofStepper.running=null;
    this.buttons.play.textContent="播放";
  }
  act(action){
    const running=ProofStepper.running===this;
    ProofStepper.stop();
    if(action==="play"){
      if(running||this.expanded||this.index===this.frames.length-1)return;
      ProofStepper.running=this;
      this.buttons.play.textContent="暂停";
      this.timer=setInterval(()=>{
        if(!this.root.isConnected||document.hidden)return this.pause();
        this.index++;
        if(this.index===this.frames.length-1)this.pause();
        this.refresh();
      },ProofStepper.delay);
      return;
    }
    if(action==="full")this.expanded=!this.expanded;
    else if(action==="reset"){this.index=0;this.expanded=false;}
    else if(!this.expanded){
      const last=this.frames.length-1;
      this.index=action==="last"?last:Math.max(0,Math.min(last,this.index+(action==="next"?1:-1)));
    }
    this.refresh();
  }
}
