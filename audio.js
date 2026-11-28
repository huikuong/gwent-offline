(function(root) {
  'use strict';
  const clamp=(v,fallback)=>Number.isFinite(Number(v))?Math.max(0,Math.min(1,Number(v))):fallback;
  function settings(value={}) {
    return {music:value.music??value.sound!==false,sound:value.sound!==false,
      musicVolume:clamp(value.musicVolume??.35,.35),effectsVolume:clamp(value.effectsVolume??.5,.5)};
  }
  function scene(view={}) {
    const s=view.state;
    if(view.screen==='game'&&s) {
      if(s.phase==='finished')return 'result';
      return s.players?.[1]?.leader!=null?'battle_leader_'+s.players[1].leader:'battle_'+(s.players?.[1]?.faction||'northern');
    }
    return ['deck','library'].includes(view.screen)?'deck':'home';
  }
  class Director {
    constructor(options={}) {
      this.tracks=options.tracks||{};this.Audio=options.Audio||root.Audio;
      this.contextFactory=options.contextFactory||(()=>new (root.AudioContext||root.webkitAudioContext)());
      this.clock=options.clock||(()=>Date.now());this.interval=options.interval||root.setInterval.bind(root);
      this.clearInterval=options.clearInterval||root.clearInterval.bind(root);
      this.options=settings();this.current=null;this.retiring=null;this.context=null;this.voices=new Set();this.effects=new Set();
      this.key=null;this.previous=null;this.unlocked=false;this.hidden=false;this.duckUntil=0;this.timer=null;
      this.cues=[];this.errors=[];this.disposed=false;this.seen=new Set();
    }
    configure(value) {
      this.options=settings(value);
      if(!this.options.sound)this.stopEffects();
      for(const slot of this.effects)slot.audio.volume=this.options.effectsVolume*slot.gain;
      if(!this.options.music||this.hidden){this.pauseMusic();return;}
      this.start();this.tick();
    }
    sync(view) {
      if(this.disposed)return;
      this.configure(view.settings||this.options);
      const key=scene(view),s=view.state,prev=this.previous;
      this.fallbackKey=view.screen==='game'&&s?.phase!=='finished'?'battle_'+(s?.players?.[1]?.faction||'northern'):null;
      if(prev&&(prev.screen!==view.screen||prev.matchId!==view.matchId||
        (prev.phase==='round_end'&&s?.phase!=='round_end')||(s?.phase==='finished'&&prev.phase!=='finished')))this.stopEffects();
      if(key!==this.key){this.key=key;this.changeTrack();}
      const current={matchId:view.matchId,screen:view.screen,phase:s?.phase,round:s?.round,drawSerial:Number(s?.drawSerial||0)};
      if(view.screen==='game'&&s&&prev?.screen==='game'&&prev.matchId===view.matchId) {
        if(s.phase==='playing'&&s.round===1&&prev.phase==='mulligan')this.once(view.matchId+':start','battle_start');
        if(s.phase==='round_end'&&s.lastRound?.winner===0&&prev.phase!=='round_end')this.once(view.matchId+':round:'+s.round,'round_win');
        if(s.phase==='finished'&&prev.phase!=='finished')this.once(view.matchId+':finish',s.winner===0?'victory':s.winner===1?'defeat':'draw');
        // The engine counts actual deck draws, not tutoring, revival or returning
        // units to hand. Coalesce simultaneous batches into one short cue.
        if(current.drawSerial>prev.drawSerial&&s.phase!=='finished')this.once(view.matchId+':draw:'+current.drawSerial,'card_draw');
      }
      this.previous=current;this.start();
    }
    baseline() {this.previous=null;}
    unlock() {
      if(this.disposed)return;
      this.unlocked=true;
      if(this.options.sound)try {this.context||=this.contextFactory();this.context.resume?.()?.catch?.(()=>{});}catch(_){}
      this.start();
    }
    setHidden(hidden) {
      this.hidden=!!hidden;
      if(this.hidden){this.pauseMusic();this.stopEffects();}
      else this.start();
    }
    track() {return this.tracks[this.key]||(this.fallbackKey?this.tracks[this.fallbackKey]:null)||null;}
    changeTrack() {
      const track=this.track();
      if(this.current?.path===track?.path)return;
      this.release(this.retiring);this.retiring=null;
      if(this.current){this.current.to=0;this.current.fadeAt=this.clock();this.current.from=this.current.audio.volume;this.retiring=this.current;this.current=null;}
      if(track?.path&&this.Audio) {
        const audio=new this.Audio(track.path);audio.loop=track.loop!==false;audio.preload='auto';audio.volume=0;
        const slot={audio,path:track.path,gain:clamp(track.gain??1,1),from:0,fadeAt:this.clock(),playing:false,pending:false,failed:false};
        audio.addEventListener?.('error',()=>{slot.failed=true;this.report('无法读取配乐文件：'+slot.path);});
        this.current=slot;
      }
      this.ensureTimer();this.start();
    }
    start() {
      if(!this.unlocked||this.hidden||!this.options.music||this.disposed)return;
      const slot=this.current;
      if(!slot||slot.failed||slot.pending||(!slot.audio.paused&&slot.playing))return;
      slot.pending=true;
      try {
        const promise=slot.audio.play();
        Promise.resolve(promise).then(()=>{
          slot.pending=false;
          if(this.current!==slot||this.hidden||!this.options.music||this.disposed){slot.audio.pause();return;}
          slot.playing=true;this.ensureTimer();
        },e=>{
          slot.pending=false;
          if(e?.name==='NotAllowedError'){this.unlocked=false;return;}
          if(e?.name!=='AbortError'){slot.failed=true;this.report('配乐播放失败：'+(e?.message||slot.path));}
        });
      }catch(e){slot.pending=false;slot.failed=true;this.report(e.message);}
    }
    pauseMusic() {
      for(const slot of [this.current,this.retiring])if(slot){slot.audio.pause();slot.playing=false;}
      this.release(this.retiring);this.retiring=null;
      if(this.timer!==null){this.clearInterval(this.timer);this.timer=null;}
    }
    ensureTimer() {if(this.timer===null&&!this.hidden&&this.options.music)this.timer=this.interval(()=>this.tick(),40);}
    tick() {
      const now=this.clock(),duck=now<this.duckUntil ? .24 : 1;
      if(this.current){
        const s=this.current,t=Math.min(1,(now-s.fadeAt)/650),volume=this.options.musicVolume*s.gain*duck;
        s.audio.volume=Math.max(0,Math.min(1,s.from+(volume-s.from)*t));
      }
      if(this.retiring){
        const s=this.retiring,t=Math.min(1,(now-s.fadeAt)/650);s.audio.volume=Math.max(0,s.from*(1-t));
        if(t===1){this.release(s);this.retiring=null;}
      }
      if(!this.retiring&&now>=this.duckUntil&&(!this.current||now-this.current.fadeAt>=650)&&this.timer!==null){this.clearInterval(this.timer);this.timer=null;}
    }
    release(slot) {if(!slot)return;slot.audio.pause();slot.audio.removeAttribute?.('src');slot.audio.load?.();slot.playing=false;}
    report(message) {this.errors.push(message);if(this.errors.length>10)this.errors.shift();}
    once(id,type) {
      if(this.seen.has(id))return;this.seen.add(id);
      if(this.seen.size>150)this.seen.delete(this.seen.values().next().value);
      this.cue(type);
    }
    cue(type='card') {
      if(!this.unlocked||this.hidden||!this.options.sound||this.options.effectsVolume===0||this.disposed)return;
      this.cues.push(type);if(this.cues.length>50)this.cues.shift();
      const clip=this.tracks['cue_'+type];
      if(clip?.path){this.playClip(clip,type!=='card_draw');return;}
      const tunes={battle_start:[[0,130.81,.4],[.14,196,.45],[.33,261.63,.65]],
        round_win:[[0,392,.18],[.14,493.88,.22],[.32,587.33,.55]],
        victory:[[0,261.63,.3],[.18,329.63,.3],[.36,392,.3],[.6,523.25,1]],
        defeat:[[0,196,.4],[.32,174.61,.4],[.65,146.83,.9]],draw:[[0,220,.5],[.3,293.66,.6]],
        card_draw:[[0,330,.08],[.07,440,.1]],card:[[0,220,.1]],round:[[0,330,.16],[.1,440,.2]]};
      const notes=tunes[type]||tunes.card;
      try {
        this.context||=this.contextFactory();const ctx=this.context;ctx.resume?.()?.catch?.(()=>{});
        for(const [delay,hz,duration] of notes){
          const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+delay;
          osc.type=type==='card'?'triangle':'sine';osc.frequency.setValueAtTime(hz,t);
          if(type==='card')osc.frequency.exponentialRampToValueAtTime(95,t+duration);
          const level=(type==='card'?.035:.1)*this.options.effectsVolume;
          gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(Math.max(.0001,level),t+.015);
          gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
          osc.connect(gain);gain.connect(ctx.destination);const voice={osc,gain};this.voices.add(voice);
          osc.onended=()=>{this.voices.delete(voice);osc.disconnect();gain.disconnect();};
          osc.start(t);osc.stop(t+duration+.03);
        }
        if(!['card','round','card_draw'].includes(type)){this.duckUntil=this.clock()+Math.max(...notes.map(n=>n[0]+n[2]))*1000+180;this.ensureTimer();this.tick();}
      }catch(e){this.report('音效不可用：'+e.message);}
    }
    playClip(track,duckMusic=true) {
      const audio=new this.Audio(track.path),gain=clamp(track.gain??1,1),slot={audio,gain,timer:null};
      const cleanup=()=>{root.clearTimeout(slot.timer);audio.pause();audio.removeAttribute?.('src');audio.load?.();this.effects.delete(slot);};
      slot.cleanup=cleanup;audio.volume=this.options.effectsVolume*gain;audio.loop=false;this.effects.add(slot);
      audio.addEventListener?.('ended',cleanup,{once:true});
      audio.addEventListener?.('error',()=>{this.report('提示音文件不可用：'+track.path);cleanup();},{once:true});
      slot.timer=root.setTimeout(cleanup,((track.duration||5)+3)*1000);
      try{Promise.resolve(audio.play()).catch(e=>{if(e?.name!=='AbortError')this.report('提示音播放失败：'+e?.message);cleanup();});}catch(e){cleanup();this.report(e.message);}
      if(duckMusic){this.duckUntil=this.clock()+(track.duration||3)*1000+150;this.ensureTimer();this.tick();}
    }
    stopEffects() {for(const {osc} of this.voices)try{osc.stop();}catch(_){}this.voices.clear();for(const slot of [...this.effects])slot.cleanup();this.duckUntil=0;}
    status() {return {key:this.key,title:this.track()?.title||'',path:this.current?.path||null,unlocked:this.unlocked,
      playing:!!this.current&&!this.current.audio.paused,hidden:this.hidden,errors:this.errors.slice(),cues:this.cues.slice()};}
    dispose(){this.disposed=true;this.stopEffects();this.pauseMusic();this.release(this.current);this.current=null;this.context?.close?.();}
  }
  root.GwentAudio={Director,scene,settings};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.GwentAudio;
})(typeof window!=='undefined'?window:globalThis);
