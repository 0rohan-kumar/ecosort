import { useState, useCallback, useEffect, useRef } from "react";

const D = {
  bg:"#050A07",surface:"#0B1210",surface2:"#0F1A14",dim:"#182218",
  border:"#152018",accent:"#00E87A",accentLo:"#003D20",
  amber:"#FFB020",red:"#FF4060",blue:"#3DADFF",purple:"#A855F7",
  text:"#D0EAD8",muted:"#3E6650",faint:"#243828",
};
const CAT_META = {
  "Organic Waste":   {color:"#22C55E",bg:"#051207",sym:"⬡"},
  "Plastic Waste":   {color:"#3B82F6",bg:"#050C1A",sym:"⬢"},
  "Paper/Cardboard": {color:"#F97316",bg:"#120800",sym:"▣"},
  "Metal Waste":     {color:"#A8A8A8",bg:"#101010",sym:"◎"},
  "Glass Waste":     {color:"#06B6D4",bg:"#030F12",sym:"◇"},
  "Electronic Waste":{color:"#A855F7",bg:"#0C0514",sym:"⚡"},
  "Hazardous Waste": {color:"#EF4444",bg:"#120404",sym:"◈"},
};

const MODES = [
  { id:"image",    label:"⊞  IMAGE",    desc:"Visual CV analysis only — sensor values simulated" },
  { id:"sensor",   label:"⊕  SENSOR",   desc:"IoT sensor array only — CV bypassed" },
  { id:"combined", label:"⊛  COMBINED", desc:"Full fusion — real image + real sensor readings" },
];

const PIPELINE_MAP = {
  image:    [{id:0,tag:"INPUT",      sub:"Image acquired",        icon:"◈"},
             {id:1,tag:"CV SCAN",    sub:"YOLOv8 inference",      icon:"◎"},
             {id:2,tag:"SIM SENSORS",sub:"Sensor simulation",     icon:"⬡"},
             {id:3,tag:"AI CLASSIFY",sub:"LLM decision engine",   icon:"◆"}],
  sensor:   [{id:0,tag:"INPUT",      sub:"Sensor values loaded",  icon:"◈"},
             {id:1,tag:"INTERPRET",  sub:"Signal analysis",       icon:"⬡"},
             {id:2,tag:"AI CLASSIFY",sub:"LLM decision engine",   icon:"◆"},
             {id:3,tag:"OUTPUT",     sub:"Classification ready",  icon:"✦"}],
  combined: [{id:0,tag:"INPUT",      sub:"Image + sensors",       icon:"◈"},
             {id:1,tag:"CV SCAN",    sub:"YOLOv8 inference",      icon:"◎"},
             {id:2,tag:"FUSE",       sub:"Multi-modal fusion",    icon:"⊛"},
             {id:3,tag:"AI CLASSIFY",sub:"LLM decision engine",   icon:"◆"}],
};

const DEF={gas_ppm:45,humidity_pct:52,temperature_c:24,ph:7.0,metal_detected:false,color_hex:"#8B7355"};

const API_BASE = "http://localhost:8000";

async function callAI(mode, imgData, mt, s) {
  try {
    if (mode === "sensor") {
      
      const res = await fetch(`${API_BASE}/analyze-sensor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(s),
      });
      if (!res.ok) throw new Error(`Backend Error: ${res.status}`);
      return await res.json();
    } else {
      
      const resB = await fetch(`data:${mt};base64,${imgData}`);
      const blob = await resB.blob();
      const fd = new FormData();
      fd.append("image", blob, "sample.jpg");

      if (mode === "combined") {
        fd.append("sensors", JSON.stringify(s));
      }

      const res = await fetch(`${API_BASE}/analyze-image`, {
        method: "POST",
        body: fd,
      });
      if (!res.ok) throw new Error(`Backend Error: ${res.status}`);
      return await res.json();
    }
  } catch (e) {
    console.error(e);
    throw new Error(e.message || "Network error. Is the backend running?");
  }
}


const Divider=({label,hi})=>(
  <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
    <div style={{width:8,height:1,background:hi?D.accent:D.muted,flexShrink:0}}/>
    <span style={{fontFamily:"monospace",fontSize:9,letterSpacing:"0.16em",color:hi?D.accent:D.muted,whiteSpace:"nowrap"}}>{label}</span>
    <div style={{flex:1,height:1,background:D.border}}/>
  </div>
);

const Slider=({label,unit,val,min,max,step,onChange,accent})=>(
  <div style={{marginBottom:13}}>
    <div style={{display:"flex",justifyContent:"space-between",marginBottom:5}}>
      <span style={{fontFamily:"monospace",fontSize:9,color:D.muted}}>{label}</span>
      <span style={{fontFamily:"monospace",fontSize:10,color:accent||D.accent}}>{val}{unit}</span>
    </div>
    <div style={{position:"relative",height:3,background:D.faint,borderRadius:2}}>
      <div style={{position:"absolute",left:0,top:0,height:"100%",width:`${((val-min)/(max-min))*100}%`,background:accent||D.accent,borderRadius:2}}/>
      <input type="range" min={min} max={max} step={step} value={val} onChange={e=>onChange(parseFloat(e.target.value))} style={{position:"absolute",inset:"-6px 0",opacity:0,cursor:"pointer",width:"100%"}}/>
    </div>
  </div>
);

const PipeNode=({step,cur,running})=>{
  const done=cur>step.id, active=cur===step.id;
  return(
    <div style={{display:"flex",flexDirection:"column",alignItems:"center"}}>
      <div style={{width:42,height:42,borderRadius:9,background:done||active?D.accentLo:D.surface2,border:`2px solid ${done||active?D.accent:D.border}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:done?14:19,color:done||active?D.accent:D.muted,transition:"all 0.3s",boxShadow:active?`0 0 16px ${D.accent}30`:"none",position:"relative"}}>
        {done?"✓":step.icon}
        {active&&running&&<div style={{position:"absolute",inset:-5,border:`1.5px solid ${D.accent}60`,borderRadius:13,animation:"ecpulse 1.1s ease-in-out infinite"}}/>}
      </div>
      <div style={{fontFamily:"monospace",fontSize:7.5,letterSpacing:"0.1em",color:done||active?D.text:D.muted,marginTop:4,textAlign:"center"}}>{step.tag}</div>
      <div style={{fontFamily:"monospace",fontSize:6.5,color:D.muted,textAlign:"center",maxWidth:72,lineHeight:1.35,marginBottom:2}}>{step.sub}</div>
    </div>
  );
};

const Tile=({label,value,hi})=>(
  <div style={{background:D.surface,border:`1px solid ${hi?D.accentLo:D.border}`,borderRadius:6,padding:"6px 9px"}}>
    <div style={{fontFamily:"monospace",fontSize:8,color:D.muted,marginBottom:2}}>{label}</div>
    <div style={{fontFamily:"monospace",fontSize:11,color:hi?D.accent:D.text}}>{value}</div>
  </div>
);


const SensorPanel=({sensors,set,accentColor})=>{
  const ac = accentColor||D.accent;
  return(
    <>
      <Slider label="GAS · MQ-135" unit=" ppm" val={sensors.gas_ppm} min={0} max={500} step={1} onChange={v=>set("gas_ppm",v)} accent={ac}/>
      <Slider label="HUMIDITY · DHT22" unit="%" val={sensors.humidity_pct} min={0} max={100} step={1} onChange={v=>set("humidity_pct",v)} accent={ac}/>
      <Slider label="TEMPERATURE · DS18B20" unit="°C" val={sensors.temperature_c} min={-10} max={85} step={0.5} onChange={v=>set("temperature_c",v)} accent={ac}/>
      <Slider label="pH SENSOR" unit="" val={sensors.ph} min={0} max={14} step={0.1} onChange={v=>set("ph",v)} accent={ac}/>
      <div style={{marginBottom:12}}>
        <div style={{fontFamily:"monospace",fontSize:9,color:D.muted,marginBottom:6}}>METAL DETECTOR · INDUCTIVE</div>
        <div style={{display:"flex",gap:5}}>
          {[{v:false,l:"○  CLEAR",c:D.muted},{v:true,l:"●  DETECTED",c:D.amber}].map(({v,l,c})=>(
            <button key={String(v)} onClick={()=>set("metal_detected",v)}
              style={{flex:1,padding:"6px 4px",border:`1px solid ${sensors.metal_detected===v?c+"80":D.border}`,borderRadius:5,background:sensors.metal_detected===v?c+"18":"transparent",color:sensors.metal_detected===v?c:D.muted,fontFamily:"monospace",fontSize:9,letterSpacing:"0.1em",cursor:"pointer",transition:"all 0.2s"}}>{l}</button>
          ))}
        </div>
      </div>
      <div style={{marginBottom:0}}>
        <div style={{fontFamily:"monospace",fontSize:9,color:D.muted,marginBottom:6}}>COLOR SENSOR · TCS3200</div>
        <div style={{display:"flex",gap:7,alignItems:"center"}}>
          <label style={{width:38,height:30,borderRadius:5,overflow:"hidden",border:`1px solid ${D.border}`,cursor:"pointer",flexShrink:0,background:sensors.color_hex}}>
            <input type="color" value={sensors.color_hex} onChange={e=>set("color_hex",e.target.value)} style={{opacity:0,width:0,height:0}}/>
          </label>
          <div style={{flex:1,background:D.surface,border:`1px solid ${D.border}`,borderRadius:5,padding:"6px 10px",fontFamily:"monospace",fontSize:11,color:D.text}}>{sensors.color_hex.toUpperCase()}</div>
        </div>
      </div>
    </>
  );
};


export default function EcoSort(){
  const [mode,setMode]=useState("image");
  const [imgData,setImg]=useState(null);
  const [imgMT,setMT]=useState("image/jpeg");
  const [imgPrev,setPrev]=useState(null);
  const [sensors,setSensors]=useState(DEF);
  const [running,setRunning]=useState(false);
  const [pipe,setPipe]=useState(-1);
  const [result,setResult]=useState(null);
  const [error,setError]=useState(null);
  const [drag,setDrag]=useState(false);
  const fileRef=useRef();

  useEffect(()=>{
    const link=document.createElement("link");
    link.rel="stylesheet";
    link.href="https://fonts.googleapis.com/css2?family=Syne:wght@700;800&display=swap";
    document.head.appendChild(link);
    const s=document.createElement("style");
    s.textContent="*{box-sizing:border-box;margin:0;padding:0}::-webkit-scrollbar{width:3px}::-webkit-scrollbar-thumb{background:#1E3A28;border-radius:2px}@keyframes ecpulse{0%,100%{opacity:.7;transform:scale(1)}50%{opacity:.15;transform:scale(1.12)}}@keyframes ecspin{from{transform:rotate(0)}to{transform:rotate(360deg)}}@keyframes ecblink{0%,100%{opacity:1}50%{opacity:.25}}@keyframes ecscan{0%{top:-5%}100%{top:108%}}@keyframes ecglow{0%,100%{box-shadow:0 0 5px #00E87A25}50%{box-shadow:0 0 14px #00E87A65}}";
    document.head.appendChild(s);
  },[]);

  const loadFile=useCallback((file)=>{
    if(!file||!file.type.startsWith("image/"))return;
    const mt=["image/jpeg","image/png","image/gif","image/webp"].includes(file.type)?file.type:"image/jpeg";
    setMT(mt);
    const r=new FileReader();
    r.onload=e=>{setPrev(e.target.result);setImg(e.target.result.split(",")[1]);};
    r.readAsDataURL(file);
    setResult(null);setPipe(-1);setError(null);
  },[]);

  const set=(k,v)=>setSensors(p=>({...p,[k]:v}));

  const switchMode=(m)=>{setMode(m);setResult(null);setPipe(-1);setError(null);};

  const needsImage = mode==="image"||mode==="combined";
  const needsSensors = mode==="sensor"||mode==="combined";
  const can = !running && (
    mode==="sensor" ||
    (mode==="image" && imgData) ||
    (mode==="combined" && imgData)
  );

  const analyze=async()=>{
    if(!can)return;
    setRunning(true);setResult(null);setError(null);setPipe(0);
    const api=callAI(mode,imgData,imgMT,sensors);
    for(let i=0;i<3;i++){await new Promise(r=>setTimeout(r,870));setPipe(i+1);}
    try{setResult(await api);setPipe(9);}
    catch(e){setError(e.message);setPipe(-1);}
    finally{setRunning(false);}
  };

  const pipeline = PIPELINE_MAP[mode];
  const meta = result?(CAT_META[result.category]||{color:D.accent,bg:D.accentLo,sym:"◈"}):null;
  const rC = result?(result.risk_level==="high"?D.red:result.risk_level==="medium"?D.amber:D.accent):D.accent;
  const modeColor = mode==="combined"?D.purple:D.accent;
  const B={border:"none",cursor:"pointer",fontFamily:"'Syne',sans-serif",transition:"all 0.2s"};

  
  const combinedMode = mode==="combined";

  return(
    <div style={{fontFamily:"'Syne',sans-serif",background:D.bg,height:"100vh",color:D.text,display:"flex",flexDirection:"column",overflow:"hidden",backgroundImage:`linear-gradient(${D.accent}04 1px,transparent 1px),linear-gradient(90deg,${D.accent}04 1px,transparent 1px)`,backgroundSize:"48px 48px"}}>

      
      <header style={{height:50,display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 16px",background:D.surface,borderBottom:`1px solid ${D.border}`,flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",gap:9}}>
          <div style={{width:26,height:26,borderRadius:6,background:D.accent,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,color:D.bg,fontWeight:900}}>⬡</div>
          <span style={{fontSize:16,fontWeight:800,letterSpacing:"-0.02em"}}>ECO<span style={{color:D.accent}}>SORT</span></span>
          <div style={{width:1,height:12,background:D.border,margin:"0 4px"}}/>
          <span style={{fontFamily:"monospace",fontSize:8,letterSpacing:"0.14em",color:D.muted}}>AI WASTE CLASSIFICATION v2.0</span>
        </div>

        
        <div style={{display:"flex",gap:2,background:D.dim,padding:3,borderRadius:8,border:`1px solid ${D.border}`}}>
          {MODES.map(({id,label})=>{
            const active=mode===id;
            const col=id==="combined"?D.purple:D.accent;
            return(
              <button key={id} onClick={()=>switchMode(id)}
                style={{...B,padding:"4px 13px",borderRadius:6,background:active?col+"22":"transparent",color:active?col:D.muted,fontSize:9,letterSpacing:"0.08em",border:`1px solid ${active?col+"50":"transparent"}`}}>{label}</button>
            );
          })}
        </div>

        <div style={{display:"flex",alignItems:"center",gap:7}}>
          <div style={{width:7,height:7,borderRadius:"50%",background:running?D.amber:modeColor,animation:running?"ecblink 0.65s infinite":"ecglow 2.5s infinite"}}/>
          <span style={{fontFamily:"monospace",fontSize:9,letterSpacing:"0.12em",color:D.muted}}>{running?"PROCESSING":"SYS ONLINE"}</span>
        </div>
      </header>

      
      <div style={{height:26,display:"flex",alignItems:"center",justifyContent:"center",background:mode==="combined"?`${D.purple}12`:D.surface2,borderBottom:`1px solid ${D.border}`,flexShrink:0}}>
        <span style={{fontFamily:"monospace",fontSize:9,letterSpacing:"0.14em",color:mode==="combined"?D.purple:D.muted}}>
          {MODES.find(m=>m.id===mode)?.desc}
        </span>
      </div>

      
      <div style={{flex:1,display:"grid",gridTemplateColumns:combinedMode?"1fr 176px 1fr":"340px 176px 1fr",overflow:"hidden",minHeight:0}}>

        
        <div style={{borderRight:`1px solid ${D.border}`,display:"flex",flexDirection:"column",overflow:"hidden"}}>
          {combinedMode?(
            
            <>
              
              <div style={{flex:"0 0 auto",padding:"13px 13px 10px",borderBottom:`1px solid ${D.border}`,display:"flex",flexDirection:"column",gap:0}}>
                <Divider label="① IMAGE INPUT"/>
                <div
                  onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)}
                  onDrop={e=>{e.preventDefault();setDrag(false);loadFile(e.dataTransfer.files[0]);}}
                  onClick={()=>!imgPrev&&fileRef.current?.click()}
                  style={{border:`2px dashed ${drag?D.purple:imgPrev?D.purple+"60":D.border}`,borderRadius:8,minHeight:140,background:drag?`${D.purple}10`:D.surface,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",cursor:imgPrev?"default":"pointer",transition:"all 0.2s",position:"relative",overflow:"hidden"}}>
                  {imgPrev?(
                    <>
                      <img src={imgPrev} alt="" style={{width:"100%",objectFit:"contain",maxHeight:145,display:"block"}}/>
                      {running&&<div style={{position:"absolute",left:0,right:0,height:2,background:`linear-gradient(90deg,transparent,${D.purple},transparent)`,animation:"ecscan 1.4s linear infinite"}}/>}
                    </>
                  ):(
                    <>
                      <div style={{fontSize:26,opacity:0.2,color:D.purple,marginBottom:7}}>⊞</div>
                      <div style={{fontFamily:"monospace",fontSize:9,letterSpacing:"0.12em",color:D.muted}}>DROP IMAGE</div>
                      <div style={{fontFamily:"monospace",fontSize:8,color:D.faint,marginTop:3}}>JPG · PNG · WEBP</div>
                    </>
                  )}
                </div>
                <input ref={fileRef} type="file" accept="image/*" style={{display:"none"}} onChange={e=>loadFile(e.target.files?.[0])}/>
                {imgPrev&&(
                  <div style={{display:"flex",gap:5,marginTop:7}}>
                    <button onClick={()=>fileRef.current?.click()} style={{...B,flex:1,padding:"5px",background:"transparent",border:`1px solid ${D.border}`,borderRadius:5,color:D.muted,fontSize:8,letterSpacing:"0.1em"}}>REPLACE</button>
                    <button onClick={()=>{setImg(null);setPrev(null);}} style={{...B,flex:1,padding:"5px",background:"transparent",border:`1px solid ${D.red}40`,borderRadius:5,color:`${D.red}80`,fontSize:8,letterSpacing:"0.1em"}}>CLEAR ×</button>
                  </div>
                )}
              </div>

              
              <div style={{flex:1,padding:"12px 13px 13px",overflowY:"auto",display:"flex",flexDirection:"column"}}>
                <Divider label="② LIVE SENSOR VALUES" hi/>
                <SensorPanel sensors={sensors} set={set} accentColor={D.purple}/>
                {error&&<div style={{marginTop:8,padding:"8px 10px",background:"#120404",border:`1px solid ${D.red}35`,borderRadius:6,fontFamily:"monospace",fontSize:9,color:D.red,lineHeight:1.5}}>⚠ {error}</div>}
                <div style={{marginTop:"auto",paddingTop:12}}>
                  <button onClick={analyze} disabled={!can}
                    style={{...B,width:"100%",padding:"12px",background:can?D.purple:D.faint,borderRadius:7,color:can?"#fff":D.muted,fontSize:13,fontWeight:800,letterSpacing:"0.06em",cursor:can?"pointer":"not-allowed",boxShadow:can?`0 4px 18px ${D.purple}30`:"none"}}>
                    {running?"PROCESSING...":"FUSE + ANALYZE →"}
                  </button>
                </div>
              </div>
            </>
          ):(
            
            <div style={{flex:1,padding:"14px 13px",display:"flex",flexDirection:"column",overflowY:"auto"}}>
              <Divider label={mode==="image"?"IMAGE INPUT":"SENSOR INPUT"}/>
              {mode==="image"?(
                <>
                  <div
                    onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)}
                    onDrop={e=>{e.preventDefault();setDrag(false);loadFile(e.dataTransfer.files[0]);}}
                    onClick={()=>!imgPrev&&fileRef.current?.click()}
                    style={{border:`2px dashed ${drag?D.accent:imgPrev?D.accentLo:D.border}`,borderRadius:9,minHeight:195,background:drag?`${D.accent}10`:D.surface,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",cursor:imgPrev?"default":"pointer",transition:"all 0.2s",position:"relative",overflow:"hidden"}}>
                    {imgPrev?(
                      <>
                        <img src={imgPrev} alt="" style={{width:"100%",objectFit:"contain",maxHeight:200,display:"block"}}/>
                        {running&&<div style={{position:"absolute",left:0,right:0,height:2,background:`linear-gradient(90deg,transparent,${D.accent},transparent)`,animation:"ecscan 1.4s linear infinite"}}/>}
                      </>
                    ):(
                      <>
                        <div style={{fontSize:32,opacity:0.17,color:D.accent,marginBottom:8}}>⊞</div>
                        <div style={{fontFamily:"monospace",fontSize:10,letterSpacing:"0.12em",color:D.muted}}>DROP IMAGE HERE</div>
                        <div style={{fontFamily:"monospace",fontSize:9,color:D.faint,marginTop:4}}>JPG · PNG · WEBP</div>
                      </>
                    )}
                  </div>
                  <input ref={fileRef} type="file" accept="image/*" style={{display:"none"}} onChange={e=>loadFile(e.target.files?.[0])}/>
                  {imgPrev&&(
                    <div style={{display:"flex",gap:6,marginTop:7}}>
                      <button onClick={()=>fileRef.current?.click()} style={{...B,flex:1,padding:"6px",background:"transparent",border:`1px solid ${D.border}`,borderRadius:5,color:D.muted,fontSize:9,letterSpacing:"0.1em"}}>REPLACE</button>
                      <button onClick={()=>{setImg(null);setPrev(null);setResult(null);setPipe(-1);}} style={{...B,flex:1,padding:"6px",background:"transparent",border:`1px solid ${D.red}40`,borderRadius:5,color:`${D.red}90`,fontSize:9,letterSpacing:"0.1em"}}>CLEAR ×</button>
                    </div>
                  )}
                  <div style={{marginTop:11,padding:"9px 11px",background:D.dim,borderRadius:6,border:`1px solid ${D.border}`,fontFamily:"monospace",fontSize:9,color:D.muted,lineHeight:1.6}}>
                    <span style={{color:D.accent}}>IMAGE MODE</span> — CV identifies item. Sensor values are simulated to match.
                  </div>
                </>
              ):(
                <>
                  <SensorPanel sensors={sensors} set={set}/>
                  <div style={{marginTop:4,padding:"9px 11px",background:D.dim,borderRadius:6,border:`1px solid ${D.border}`,fontFamily:"monospace",fontSize:9,color:D.muted,lineHeight:1.6}}>
                    <span style={{color:D.accent}}>SENSOR MODE</span> — CV bypassed. Classification from sensor signals only.
                  </div>
                </>
              )}
              {error&&<div style={{marginTop:9,padding:"9px 11px",background:"#120404",border:`1px solid ${D.red}35`,borderRadius:6,fontFamily:"monospace",fontSize:9,color:D.red,lineHeight:1.5}}>⚠ {error}</div>}
              <div style={{marginTop:"auto",paddingTop:13}}>
                <button onClick={analyze} disabled={!can}
                  style={{...B,width:"100%",padding:"12px",background:can?D.accent:D.faint,borderRadius:7,color:can?D.bg:D.muted,fontSize:13,fontWeight:800,letterSpacing:"0.06em",cursor:can?"pointer":"not-allowed",boxShadow:can?`0 4px 18px ${D.accent}30`:"none"}}>
                  {running?"PROCESSING...":"ANALYZE SAMPLE →"}
                </button>
              </div>
            </div>
          )}
        </div>

        
        <div style={{borderRight:`1px solid ${D.border}`,background:D.surface,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"16px 6px",gap:0}}>
          <div style={{fontFamily:"monospace",fontSize:8,letterSpacing:"0.2em",color:D.muted,marginBottom:16,textAlign:"center"}}>PIPELINE</div>
          {pipeline.map((step,i)=>(
            <div key={step.id} style={{display:"flex",flexDirection:"column",alignItems:"center"}}>
              <PipeNode step={step} cur={pipe} running={running}/>
              {i<3&&<div style={{width:2,height:18,borderRadius:1,margin:"1px 0",background:pipe>step.id?modeColor:D.border,transition:"background 0.3s"}}/>}
            </div>
          ))}
          {pipe>=9&&<div style={{marginTop:10,fontFamily:"monospace",fontSize:8,letterSpacing:"0.12em",color:modeColor,textAlign:"center"}}>COMPLETE ✓</div>}

          
          <div style={{marginTop:20,padding:"5px 10px",background:mode==="combined"?`${D.purple}15`:D.accentLo,border:`1px solid ${modeColor}30`,borderRadius:6,textAlign:"center"}}>
            <div style={{fontFamily:"monospace",fontSize:7,letterSpacing:"0.14em",color:modeColor}}>{mode.toUpperCase()}</div>
          </div>
        </div>

        
        <div style={{padding:"14px 13px",overflowY:"auto",display:"flex",flexDirection:"column"}}>
          <Divider label="CLASSIFICATION OUTPUT" hi={!!result}/>

          {!result&&!running&&(
            <div style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:10,opacity:0.32}}>
              <div style={{fontSize:48,color:modeColor}}>◎</div>
              <div style={{fontFamily:"monospace",fontSize:10,letterSpacing:"0.15em",color:D.muted,textAlign:"center",lineHeight:1.8}}>
                AWAITING SAMPLE<br/>
                <span style={{fontSize:9}}>
                  {mode==="image"?"upload an image"
                    :mode==="sensor"?"configure sensor values"
                    :"upload image + set sensor values"}
                </span>
              </div>
            </div>
          )}

          {running&&!result&&(
            <div style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:18}}>
              <div style={{width:46,height:46,border:`2px solid ${D.border}`,borderTop:`2px solid ${modeColor}`,borderRadius:"50%",animation:"ecspin 0.75s linear infinite"}}/>
              <div style={{fontFamily:"monospace",fontSize:10,color:modeColor,letterSpacing:"0.18em",animation:"ecblink 1.3s ease-in-out infinite"}}>
                {mode==="combined"?"FUSING SIGNALS...":"PROCESSING SAMPLE..."}
              </div>
            </div>
          )}

          {result&&meta&&(
            <div style={{display:"flex",flexDirection:"column",gap:10}}>

              
              <div style={{background:meta.bg,border:`1px solid ${meta.color}30`,borderRadius:10,padding:"14px 16px",display:"flex",alignItems:"center",gap:14}}>
                <div style={{width:52,height:52,flexShrink:0,borderRadius:10,background:`${meta.color}18`,border:`2px solid ${meta.color}45`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,color:meta.color}}>{meta.sym}</div>
                <div style={{flex:1}}>
                  <div style={{fontFamily:"monospace",fontSize:8,letterSpacing:"0.15em",color:D.muted,marginBottom:3}}>CLASSIFIED AS</div>
                  <div style={{fontSize:18,fontWeight:800,color:meta.color,lineHeight:1.1,letterSpacing:"-0.01em"}}>{result.category}</div>
                  <div style={{fontSize:12,color:D.muted,marginTop:3}}>{result.subcategory}</div>
                </div>
                
                {mode==="combined"&&(
                  <div style={{padding:"4px 10px",background:`${D.purple}20`,border:`1px solid ${D.purple}40`,borderRadius:6,fontFamily:"monospace",fontSize:8,letterSpacing:"0.1em",color:D.purple,flexShrink:0}}>⊛ FUSED</div>
                )}
              </div>

              
              <div style={{display:"flex",gap:9}}>
                <div style={{flex:1,background:D.surface,border:`1px solid ${D.border}`,borderRadius:7,padding:"11px 13px",textAlign:"center"}}>
                  <div style={{fontFamily:"monospace",fontSize:8,letterSpacing:"0.15em",color:D.muted,marginBottom:6}}>CONFIDENCE</div>
                  <div style={{fontSize:30,fontWeight:700,fontFamily:"monospace",color:modeColor}}>{result.confidence}%</div>
                  <div style={{marginTop:7,height:3,background:D.faint,borderRadius:2}}>
                    <div style={{width:`${result.confidence}%`,height:"100%",background:result.confidence>75?modeColor:result.confidence>50?D.amber:D.red,borderRadius:2,transition:"width 0.6s ease"}}/>
                  </div>
                </div>
                <div style={{flex:1,background:D.surface,border:`1px solid ${D.border}`,borderRadius:7,padding:"11px 13px",textAlign:"center"}}>
                  <div style={{fontFamily:"monospace",fontSize:8,letterSpacing:"0.15em",color:D.muted,marginBottom:6}}>RISK LEVEL</div>
                  <div style={{fontSize:18,fontWeight:700,fontFamily:"monospace",color:rC,textTransform:"uppercase",letterSpacing:"0.05em"}}>{result.risk_level}</div>
                  <div style={{display:"inline-block",marginTop:7,padding:"2px 9px",background:`${rC}18`,border:`1px solid ${rC}35`,borderRadius:4,fontFamily:"monospace",fontSize:8,letterSpacing:"0.1em",color:rC}}>
                    {result.risk_level==="high"?"⚠  CAUTION":result.risk_level==="medium"?"◈  MONITOR":"✓  SAFE"}
                  </div>
                </div>
              </div>

              
              <div style={{background:D.surface,border:`1px solid ${D.border}`,borderRadius:7,padding:"12px 13px"}}>
                <Divider label="KEY SIGNALS"/>
                {result.key_signals?.visual?.length>0&&(
                  <div style={{marginBottom:9}}>
                    <div style={{fontFamily:"monospace",fontSize:8,letterSpacing:"0.14em",color:D.blue,marginBottom:6}}>▸ VISUAL CUES</div>
                    {result.key_signals.visual.map((s,i)=>(
                      <div key={i} style={{display:"flex",gap:7,marginBottom:4,fontSize:12,color:D.text,lineHeight:1.45}}>
                        <span style={{color:D.accent,flexShrink:0,fontFamily:"monospace"}}>›</span><span>{s}</span>
                      </div>
                    ))}
                  </div>
                )}
                {result.key_signals?.sensor?.length>0&&(
                  <div>
                    <div style={{fontFamily:"monospace",fontSize:8,letterSpacing:"0.14em",color:D.amber,marginBottom:6}}>▸ SENSOR INDICATORS</div>
                    {result.key_signals.sensor.map((s,i)=>(
                      <div key={i} style={{display:"flex",gap:7,marginBottom:4,fontSize:12,color:D.text,lineHeight:1.45}}>
                        <span style={{color:D.amber,flexShrink:0,fontFamily:"monospace"}}>›</span><span>{s}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              
              {result.simulated_sensors&&(
                <div style={{background:D.surface,border:`1px solid ${D.border}`,borderRadius:7,padding:"12px 13px"}}>
                  <Divider label={mode==="combined"?"FUSED SENSOR READINGS":"SENSOR ARRAY READINGS"}/>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:7}}>
                    <Tile label="GAS (ppm)" value={mode==="combined"?sensors.gas_ppm:result.simulated_sensors.gas_ppm}/>
                    <Tile label="HUMIDITY" value={`${mode==="combined"?sensors.humidity_pct:result.simulated_sensors.humidity_pct}%`}/>
                    <Tile label="TEMP" value={`${mode==="combined"?sensors.temperature_c:result.simulated_sensors.temperature_c}°C`}/>
                    <Tile label="pH" value={mode==="combined"?sensors.ph:result.simulated_sensors.ph}/>
                    <Tile label="METAL" value={(mode==="combined"?sensors.metal_detected:result.simulated_sensors.metal_detected)?"DETECTED":"CLEAR"} hi={mode==="combined"?sensors.metal_detected:result.simulated_sensors.metal_detected}/>
                    <div style={{background:D.surface,border:`1px solid ${D.border}`,borderRadius:6,padding:"6px 9px",display:"flex",alignItems:"center",gap:7}}>
                      <div style={{width:18,height:18,borderRadius:4,flexShrink:0,background:mode==="combined"?sensors.color_hex:(result.simulated_sensors.color_hex||"#888"),border:"1px solid #fff1"}}/>
                      <div>
                        <div style={{fontFamily:"monospace",fontSize:8,color:D.muted}}>COLOR</div>
                        <div style={{fontFamily:"monospace",fontSize:9,color:D.text,marginTop:1}}>{mode==="combined"?sensors.color_hex:result.simulated_sensors.color_hex}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              
              <div style={{background:mode==="combined"?`${D.purple}12`:`${D.accentLo}50`,border:`1px solid ${modeColor}20`,borderRadius:7,padding:"12px 13px"}}>
                <Divider label="AI REASONING" hi/>
                <div style={{fontSize:13,lineHeight:1.75,color:D.text,fontStyle:"italic"}}>"{result.reasoning}"</div>
              </div>

              
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 11px",background:D.dim,borderRadius:6,border:`1px solid ${D.border}`,fontFamily:"monospace",fontSize:9,color:D.muted}}>
                <span>MODE: <span style={{color:modeColor}}>{mode==="image"?"IMAGE + SIM SENSORS":mode==="sensor"?"SENSOR-ONLY":"IMAGE + LIVE SENSORS"}</span></span>
                <button onClick={()=>{setResult(null);setPipe(-1);}} style={{...B,background:"transparent",border:`1px solid ${D.border}`,borderRadius:5,padding:"4px 10px",color:D.muted,fontSize:9,letterSpacing:"0.1em"}}>← NEW</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
