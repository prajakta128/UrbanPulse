/* ============================================================
   simulation2.js — UrbanPulse Live City Simulation v5
   
   Changes in this version:
   1. Active Vehicles = live SUM of all 6 node queues
   2. Timers count DOWN in real-time (not static labels)
   3. System Flow = 6 large boxes in one row, highlight active step
   4. Neighbour comms: N-01↔N-02, N-01↔N-04 (grid-based neighbours)
   ============================================================ */

const SIM = (() => {

  /* ── Node maps ── */
  const NODE_MAP = {
    signal1:{id:'A',cx:200,cy:150}, signal2:{id:'B',cx:460,cy:150},
    signal3:{id:'C',cx:740,cy:150}, signal4:{id:'D',cx:200,cy:318},
    signal5:{id:'E',cx:460,cy:318}, signal6:{id:'F',cx:740,cy:318},
  };
  const SIG_TO_NODE = {signal1:'A',signal2:'B',signal3:'C',signal4:'D',signal5:'E',signal6:'F'};
  const ROAD_MAP = {
    signal1:['rHA','rVA','rVB'], signal2:['rHB','rHC','rVD','rVE'],
    signal3:['rHC','rHD','rVG','rVH'], signal4:['rHE','rVB','rVC'],
    signal5:['rHE','rHF','rVE','rVF'], signal6:['rHF','rVH','rVI'],
  };
  const NODE_TO_SIG = {A:'signal1',B:'signal2',C:'signal3',D:'signal4',E:'signal5',F:'signal6'};
  const NODE_NUM    = {A:'1',B:'2',C:'3',D:'4',E:'5',F:'6'};

  /* ── Grid neighbours (actual road connections) ──
     Each node knows its horizontal and vertical neighbours */
  const NEIGHBOURS = {
    A:['B','D'],  // N-01 → N-02 (east), N-04 (south)
    B:['A','C','E'],  // N-02 → N-01 (west), N-03 (east), N-05 (south)
    C:['B','F'],      // N-03 → N-02 (west), N-06 (south)
    D:['A','E'],      // N-04 → N-01 (north), N-05 (east)
    E:['D','B','F'],  // N-05 → N-04 (west), N-02 (north), N-06 (east)
    F:['E','C'],      // N-06 → N-05 (west), N-03 (north)
  };

  /* ── Theme colours ── */
  const PC = {
    GREEN:()=>isDark()?'#34D399':'#0D7A5F',
    AMBER:()=>isDark()?'#FCD34D':'#B45309',
    RED:  ()=>isDark()?'#F87171':'#991B1B',
  };
  const RC = {
    GREEN:()=>isDark()?'#34D399':'#0D7A5F',
    AMBER:()=>isDark()?'#FCD34D':'#92400E',
    RED:  ()=>isDark()?'#F87171':'#991B1B',
  };
  function isDark(){return document.documentElement.getAttribute('data-theme')==='dark';}

  /* ── AI green time: 10veh→10s, 40veh→22s, 100veh→33s, 150veh→40s ── */
  const MIN_G=8, MAX_G=40;
  function calcGT(count){
    return Math.round(MIN_G+Math.sqrt(Math.min(count,150)/150)*(MAX_G-MIN_G));
  }

  /* ── Scenarios ── */
  const SCENARIOS = {
    'Morning Peak':{
      counts:{A:82,B:147,C:64,D:45,E:38,F:109},
      desc:'High-density commuter traffic. N-02 (147 veh) gets longest green phase; N-05 (38 veh) gets shortest. All durations AI-computed from live queue length each cycle.',
      vehicles:485,speedMult:1.4,
      icon:'🌅',badge:'PEAK HOUR',
      tags:['🚗 High Density','⚡ Green Wave','🧠 AI Priority','📡 Swarm Active'],
    },
    'Normal Flow':{
      counts:{A:28,B:34,C:22,D:18,E:26,F:20},
      desc:'Balanced daytime traffic across all 6 nodes. Moderate queue lengths produce 14–20s adaptive green cycles. Network efficiency at 94%.',
      vehicles:220,speedMult:1.0,
      icon:'🏙️',badge:'NORMAL',
      tags:['✅ Balanced Load','⏱ 14–20s Cycles','🔋 Efficient','📊 94% Capacity'],
    },
    'Low Traffic':{
      counts:{A:4,B:6,C:3,D:5,E:4,F:7},
      desc:'Off-peak demand-responsive mode. Minimal queues trigger minimum green times (8–10s). Signals cycle rapidly. Energy consumption reduced 84%.',
      vehicles:48,speedMult:0.4,
      icon:'🌙',badge:'OFF-PEAK',
      tags:['🌙 Night Mode','⚡ 8–10s Cycles','🔋 Energy Save','🔇 Low Demand'],
    },
    'Incident':{
      counts:{A:210,B:280,C:88,D:95,E:190,F:72},
      desc:'Incident detected on Main & 3rd. Swarm auto-rerouting 200+ vehicles. N-02 (280 veh) triggers maximum green time. Emergency services notified via blockchain.',
      vehicles:310,speedMult:0.55,
      icon:'⚠️',badge:'INCIDENT',
      tags:['⚠️ Incident Active','🔀 Auto-Reroute','🚨 Max Priority','🔗 Chain Alert'],
    },
    'Emergency':{
      counts:{A:45,B:52,C:40,D:38,E:44,F:50},
      desc:'Emergency vehicle corridor N-01→N-02→N-03 pre-cleared in 4.2s. Each node notifies its grid neighbours. All clearance decisions immutably logged to blockchain.',
      vehicles:380,speedMult:1.0,
      icon:'🚨',badge:'EMERGENCY',
      tags:['🚑 Corridor Clear','📡 Priority Mode','🔗 Chain Log','✅ 4.2s Clearance'],
    },
  };

  /* ── Intersection pairs: A↔D, B↔E, C↔F always opposite ── */
  const PAIRS=[
    {top:'A',bot:'D',label:'1st Ave',startWithTop:true},
    {top:'B',bot:'E',label:'3rd Ave',startWithTop:false},
    {top:'C',bot:'F',label:'5th Ave',startWithTop:true},
  ];
  const STAGGER_MS=[0,4000,9000];

  /* ── State ── */
  let liveCounts  ={A:30,B:30,C:30,D:30,E:30,F:30};
  let baseScenario={};
  let activeScenario=null;
  let speedMult=1.0;
  let decisionCount=0;
  let commIdx=0;
  const COMM_IDS=['cl1','cl2','cl3','cl4','cl5'];
  const pairTimers={};
  // Countdown timers: one interval per node
  const countdownIntervals={};
  // Current phase end timestamps per node
  const phaseEnds={};

  /* ════════════════════════════════════════════════
     FLOW STEPS — 6 steps in one highlighted row
  ════════════════════════════════════════════════ */
  const FLOW_STEPS=[
    {id:'fs0',icon:'🔍',title:'Sensor Detect',   desc:'Node counts queue'},
    {id:'fs1',icon:'📡',title:'Swarm Broadcast',  desc:'Reports to neighbours'},
    {id:'fs2',icon:'🧠',title:'AI Compute',       desc:'Server calculates green time'},
    {id:'fs3',icon:'🚦',title:'Signal Adapt',     desc:'Phase applied to node'},
    {id:'fs4',icon:'🔗',title:'Chain Log',        desc:'Decision hashed to ledger'},
    {id:'fs5',icon:'✅',title:'Cycle Complete',   desc:'Next cycle pre-planned'},
  ];
  let currentFlowStep=-1;
  let flowAnimTimer=null;

  function buildFlowUI(){
    const section=document.getElementById('system-log-section'); if(!section) return;
    section.innerHTML=`
      <div class="sflow-header">
        <span class="sflow-title">⚙ Live System Flow</span>
        <span id="slog-scenario-lbl" class="sflow-scenario"></span>
      </div>
      <div class="sflow-row" id="sflow-row">
        ${FLOW_STEPS.map((s,i)=>`
          <div class="sflow-box" id="${s.id}">
            <div class="sflow-icon">${s.icon}</div>
            <div class="sflow-step-title">${s.title}</div>
            <div class="sflow-step-desc">${s.desc}</div>
            <div class="sflow-connector">${i<5?'→':''}</div>
          </div>
        `).join('')}
      </div>`;
  }

  function highlightFlowStep(stepIdx){
    FLOW_STEPS.forEach((s,i)=>{
      const el=document.getElementById(s.id); if(!el) return;
      el.classList.toggle('active',i===stepIdx);
      el.classList.toggle('done',i<stepIdx);
    });
    currentFlowStep=stepIdx;
  }

  function animateFlow(){
    // Animate through steps 0→5 continuously — loops forever
    if(flowAnimTimer) clearTimeout(flowAnimTimer);
    let step=0;
    function next(){
      highlightFlowStep(step);
      if(step<FLOW_STEPS.length-1){
        step++;
        flowAnimTimer=setTimeout(next,700);
      } else {
        // Brief pause at last step, then reset and loop from step 0
        flowAnimTimer=setTimeout(()=>{
          FLOW_STEPS.forEach(s=>{
            const el=document.getElementById(s.id);
            if(el){el.classList.remove('active','done');}
          });
          currentFlowStep=-1;
          step=0;
          flowAnimTimer=setTimeout(next,400); // restart loop
        },1200);
      }
    }
    next();
  }

  /* ════════════════════════════════════════════════
     INIT
  ════════════════════════════════════════════════ */
  function init(){
    buildScenarioBtns();
    buildSignalRows();
    buildFlowUI();
    setupTooltips();
    startVehicleAnim();
    startCommPulses();

    API.on('swarm_message',onSwarmMsg);
    API.on('connected',()=>setEl('nav-status-text','System Active'));
    API.on('disconnected',()=>setEl('nav-status-text','Reconnecting'));
    // TASK 11: Handle real backend emergency preemption event via SSE
    API.on('emergency_preempt',(data)=>{
      // Visual corridor clear: force green on each node in the route
      const routeMap={signal1:'A',signal2:'B',signal3:'C',signal4:'D',signal5:'E',signal6:'F'};
      const route=data.route||['signal1','signal2','signal3'];
      let delay=0;
      route.forEach(sid=>{
        const nodeId=routeMap[sid];
        if(nodeId){
          setTimeout(()=>forceGreen(nodeId),delay);
          delay+=800;
        }
      });
    });
    API.on('signal_update',(s)=>{
      // FIX 4: Phase comes from backend SSE — single source of truth
      const nodeId=SIG_TO_NODE[s.signal_id];
      if(nodeId){
        // Update car count from real backend (now real vehicles, not congestion %)
        if(!activeScenario) liveCounts[nodeId]=s.car_count||liveCounts[nodeId];
        // Apply real phase from backend to node indicator dots
        if(s.phase){
          const dot=document.getElementById('sdot-'+nodeId);
          const tmr=document.getElementById('timer-'+nodeId);
          if(dot) dot.className='sig-indicator '+(s.phase||'').toLowerCase();
          if(tmr) tmr.className='sig-timer '+(s.phase||'').toLowerCase();
        }
      }
      decisionCount++;
      setEl('kpi-decisions',decisionCount.toLocaleString());
      API.getChainLength().then(d=>setEl('kpi-blockchain',(d.length||0).toLocaleString())).catch(()=>{});
    });

    setInterval(pollBackendCounts,8000);
    API.getChainLength().then(d=>setEl('kpi-blockchain',(d.length||0).toLocaleString())).catch(()=>{});

    setTimeout(()=>{
      document.querySelector('.scenario-btn')?.classList.add('active');
      applyScenario('Morning Peak');
    },400);
  }

  function pollBackendCounts(){
    if(!activeScenario) return;
    API.getSignals().then(data=>{
      Object.entries(data).forEach(([sigId,s])=>{
        const nodeId=SIG_TO_NODE[sigId];
        if(nodeId&&s.car_count!=null){
          const base=(baseScenario||{})[nodeId]||liveCounts[nodeId];
          liveCounts[nodeId]=Math.round((s.car_count+base)/2);
        }
      });
      updateVehicleKPI();
    }).catch(()=>{});
  }

  /* ── Vehicle KPI = SUM of all live counts ── */
  function updateVehicleKPI(){
    const total=Object.values(liveCounts).reduce((a,b)=>a+b,0);
    setEl('kpi-vehicles', total.toLocaleString());
    setEl('stat-vehicles', total.toLocaleString());

    const allGT=Object.values(liveCounts).map(c=>calcGT(c));
    const avgGT=Math.round(allGT.reduce((a,b)=>a+b,0)/allGT.length);
    setEl('kpi-avg-green', avgGT+'s');
    setEl('stat-avg-green', avgGT+'s');

    // Actual vehicle wait ≈ cycle time minus own green phase
    // cycle = green + amber(2s) + opposing green; approximate opposing green = avgGT
    const avgWait=Math.round(avgGT + 2); // min wait = next cycle red phase
    // Wait reduction vs Fixed Cycle baseline (68s)
    const FIXED_BASELINE=68;
    const reduction=Math.max(5, Math.round(((FIXED_BASELINE-avgWait)/FIXED_BASELINE)*100));
    setEl('kpi-wait', reduction+'%');
  }

  /* ════════════════════════════════════════════════
     SCENARIO
  ════════════════════════════════════════════════ */
  function buildScenarioBtns(){
    const wrap=document.getElementById('scenario-btns'); if(!wrap) return;
    wrap.innerHTML='';
    Object.entries(SCENARIOS).forEach(([name,s],i)=>{
      const btn=document.createElement('button');
      btn.className='scenario-btn'+(i===0?' active':'');
      btn.innerHTML=`
        <div class="scenario-btn-inner">
          <span class="scenario-btn-icon">${s.icon||'🚦'}</span>
          <div class="scenario-btn-text">
            <div class="scenario-btn-name">${name}</div>
            <div class="scenario-btn-tag">${s.badge||'MODE'}</div>
          </div>
        </div>`;
      btn.onclick=()=>{
        document.querySelectorAll('.scenario-btn').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');
        applyScenario(name);
      };
      wrap.appendChild(btn);
    });
  }

  function applyScenario(name){
    activeScenario=name;
    const s=SCENARIOS[name]; if(!s) return;
    speedMult=s.speedMult||1.0;
    baseScenario={...s.counts};
    Object.keys(s.counts).forEach(id=>{liveCounts[id]=s.counts[id];});

    setEl('scenario-active-name',name);
    setEl('scenario-desc',s.desc);
    setEl('slog-scenario-lbl',name);
    // Update network overview badge and tags
    const badge=document.getElementById('net-badge');
    if(badge) badge.textContent=s.badge||'ACTIVE';
    const tagsEl=document.getElementById('net-tags');
    if(tagsEl&&s.tags){
      tagsEl.innerHTML=s.tags.map(t=>`<span class="net-tag">${t}</span>`).join('');
    }

    updateVehicleKPI();
    Object.entries(liveCounts).forEach(([id,c])=>{
      const el=document.getElementById('sw-count-'+id); if(el) el.textContent=c+' veh';
    });

    // Cancel all running pair timers and countdowns
    Object.values(pairTimers).forEach(t=>clearTimeout(t));
    Object.keys(pairTimers).forEach(k=>delete pairTimers[k]);
    Object.values(countdownIntervals).forEach(t=>clearInterval(t));
    Object.keys(countdownIntervals).forEach(k=>delete countdownIntervals[k]);

    // Start each pair with stagger
    PAIRS.forEach((pair,i)=>{
      pairTimers['start_'+i]=setTimeout(()=>startPair(pair,i,pair.startWithTop),STAGGER_MS[i]);
    });
  }

  /* ════════════════════════════════════════════════
     PAIR CYCLE ENGINE
  ════════════════════════════════════════════════ */
  function startPair(pair,idx,topIsGreen){
    if(!activeScenario) return;

    const greenId=topIsGreen?pair.top:pair.bot;
    const redId  =topIsGreen?pair.bot:pair.top;

    liveCounts[greenId]=fluctuate(baseScenario[greenId]||liveCounts[greenId]||20);
    liveCounts[redId]  =fluctuate(baseScenario[redId]  ||liveCounts[redId]  ||20);
    updateVehicleKPI();

    const gCount=liveCounts[greenId];
    const rCount=liveCounts[redId];
    const gTime =calcGT(gCount);
    const rTime =calcGT(rCount);
    const AMBER =2000;

    const gNum=NODE_NUM[greenId];
    const rNum=NODE_NUM[redId];

    // ── Step 1: GREEN / RED ──
    paint(greenId,'GREEN',gCount,gTime,rTime);
    paint(redId,  'RED',  rCount,rTime,gTime);
    startCountdown(greenId,gTime);
    startCountdown(redId,  rTime);  // RED node counts down its wait time

    // Animate flow steps
    animateFlow();

    // Neighbour communications — real grid neighbours only
    const greenNeighbours=NEIGHBOURS[greenId]||[];
    greenNeighbours.forEach((nbr,ni)=>{
      const nbrNum=NODE_NUM[nbr];
      setTimeout(()=>{
        onSwarmMsg({
          from:'N-0'+gNum, to:'N-0'+nbrNum,
          msg:`Queue: ${gCount} veh, green=${gTime}s — heads-up`,
          color:gCount>80?'#DC2626':gCount>40?'#92400E':'#0D7A5F',
          time:ts(),
        });
      },ni*400);
    });

    // AI decision message
    setTimeout(()=>{
      onSwarmMsg({
        from:'AI-SERVER', to:'N-0'+gNum,
        msg:`Allocated ${gTime}s green (${gCount} veh queue)`,
        color:'#1D4ED8', time:ts(),
      });
    },600);

    // ── Step 2: AMBER after green time ──
    pairTimers['a_'+idx]=setTimeout(()=>{
      paint(greenId,'AMBER',gCount,2,rTime);
      onSwarmMsg({
        from:'N-0'+gNum, to:'N-0'+rNum,
        msg:`Amber phase — your turn next, ${rTime}s green`,
        color:'#B45309', time:ts(),
      });
    },gTime*1000);

    // ── Step 3: SWAP after amber ──
    pairTimers['s_'+idx]=setTimeout(()=>{
      // Blockchain
      onSwarmMsg({
        from:'N-0'+gNum, to:'CHAIN',
        msg:`Cycle done — ${gCount} veh processed, ${gTime}s green`,
        color:'#0D7A5F', time:ts(),
      });
      setTimeout(()=>{
        onSwarmMsg({
          from:'CHAIN', to:'ALL',
          msg:`Block mined: N-0${gNum} decision verified`,
          color:'#6D28D9', time:ts(),
        });
        decisionCount++;
        setEl('kpi-decisions',decisionCount.toLocaleString());
        API.getChainLength().then(d=>setEl('kpi-blockchain',(d.length||0).toLocaleString())).catch(()=>{});
      },600);

      startPair(pair,idx,!topIsGreen);
    },gTime*1000+AMBER);
  }

  /* ── Real-time countdown per node ── */
  function startCountdown(id,seconds){
    if(countdownIntervals[id]) clearInterval(countdownIntervals[id]);
    let remaining=seconds;
    const tmr=document.getElementById('timer-'+id);
    countdownIntervals[id]=setInterval(()=>{
      remaining--;
      if(remaining<=0){ clearInterval(countdownIntervals[id]); delete countdownIntervals[id]; return; }
      if(tmr) tmr.textContent=remaining+'s';
    },1000);
  }

  /* ── Paint one node ── */
  function paint(id,phase,count,ownTime,waitTime){
    // Keep nodePhase in sync so vehicle blocker knows current signal state
    nodePhase[id] = phase;

    const color=PC[phase](), road=RC[phase]();
    const sig=document.getElementById('sig-'+id);
    const dot=document.getElementById('sdot-'+id);
    const tmr=document.getElementById('timer-'+id);
    const det=document.getElementById('sdetail-'+id);
    const cnt=document.getElementById('sw-count-'+id);
    if(sig) sig.setAttribute('fill',color);
    if(dot) dot.className='sig-indicator '+phase.toLowerCase();
    if(det) det.textContent=count+' vehicles · '+phase;
    if(cnt) cnt.textContent=count+' veh';
    const label=phase==='GREEN'?ownTime+'s':phase==='AMBER'?'2s':waitTime+'s';
    if(tmr){tmr.textContent=label; tmr.className='sig-timer '+phase.toLowerCase();}
    const sidKey=NODE_TO_SIG[id];
    (ROAD_MAP[sidKey]||[]).forEach(rid=>{const el=document.getElementById(rid);if(el)el.setAttribute('stroke',road);});
  }

  function fluctuate(base){
    const d=Math.round(base*0.15);
    return Math.max(2,base+Math.floor(Math.random()*(d*2+1))-d);
  }

  /* ════════════════════════════════════════════════
     SIDEBAR SIGNAL ROWS
  ════════════════════════════════════════════════ */
  function buildSignalRows(){
    const list=document.getElementById('signal-list'); if(!list) return;
    list.innerHTML='';
    const labels={
      A:'N-01 · Main St & 1st Ave',B:'N-02 · Main St & 3rd Ave',C:'N-03 · Main St & 5th Ave',
      D:'N-04 · Park Blvd & 1st Ave',E:'N-05 · Park Blvd & 3rd Ave',F:'N-06 · Park Blvd & 5th Ave',
    };
    Object.entries(NODE_MAP).forEach(([,node])=>{
      const row=document.createElement('div'); row.className='signal-row';
      row.innerHTML=`
        <div class="sig-indicator green" id="sdot-${node.id}"></div>
        <div class="sig-info">
          <div class="sig-name" id="sname-${node.id}">${labels[node.id]}</div>
          <div class="sig-detail" id="sdetail-${node.id}">Initialising…</div>
        </div>
        <div class="sig-timer green" id="timer-${node.id}">—</div>`;
      list.appendChild(row);
    });
  }

  /* ════════════════════════════════════════════════
     COMM LOG
  ════════════════════════════════════════════════ */
  function onSwarmMsg(msg){
    const log=document.getElementById('comm-log'); if(!log) return;
    const item=document.createElement('div'); item.className='comm-entry';
    item.innerHTML=`
      <div class="comm-dot" style="background:${msg.color||'#1D4ED8'}"></div>
      <div class="comm-body">
        <div class="comm-msg">${msg.from} → ${msg.to}: ${msg.msg}</div>
        <div class="comm-time">${msg.time||ts()}</div>
      </div>`;
    log.insertBefore(item,log.firstChild);
    while(log.children.length>12) log.removeChild(log.lastChild);
    const el=document.getElementById(COMM_IDS[commIdx%COMM_IDS.length]);
    if(el){el.style.opacity='.7';setTimeout(()=>{if(el)el.style.opacity='0';},900);}
    commIdx++;
  }

  /* ════════════════════════════════════════════════
     TOOLTIPS
  ════════════════════════════════════════════════ */
  function setupTooltips(){
    const tt=document.getElementById('node-tooltip'); if(!tt) return;
    const streetH=['Main St','Main St','Main St','Park Blvd','Park Blvd','Park Blvd'];
    const streetV=['1st Ave','3rd Ave','5th Ave','1st Ave','3rd Ave','5th Ave'];
    const nodeList=['A','B','C','D','E','F'];
    Object.entries(NODE_MAP).forEach(([,node])=>{
      const grp=document.getElementById('node-group-'+node.id); if(!grp) return;
      const ni=nodeList.indexOf(node.id);
      grp.addEventListener('mouseenter',()=>{
        const count=liveCounts[node.id]||30;
        const gt=calcGT(count);
        const det=document.getElementById('sdetail-'+node.id);
        const phase=(det?.textContent||'').split('·')[1]?.trim()||'—';
        const nbrs=(NEIGHBOURS[node.id]||[]).map(n=>'N-0'+NODE_NUM[n]).join(', ');
        tt.innerHTML=`
          <div class="tt-header">Node ${node.id} — ${streetH[ni]} & ${streetV[ni]}</div>
          <div class="tt-row"><span class="tt-key">Phase</span><span class="tt-val"><span class="tt-badge ${phase.toLowerCase()}">${phase}</span></span></div>
          <div class="tt-row"><span class="tt-key">Queue</span><span class="tt-val">${count} vehicles</span></div>
          <div class="tt-row"><span class="tt-key">AI green time</span><span class="tt-val">${gt}s</span></div>
          <div class="tt-row"><span class="tt-key">Neighbours</span><span class="tt-val">${nbrs}</span></div>
          <div class="tt-row"><span class="tt-key">Fixed baseline</span><span class="tt-val"><s style="color:var(--text-tertiary)">68s</s></span></div>`;
        const svg=document.getElementById('city-svg');
        const rect=svg.getBoundingClientRect();
        tt.style.left=(node.cx*(rect.width/900)+rect.left-120)+'px';
        tt.style.top =(node.cy*(rect.height/480)+rect.top-150)+'px';
        tt.classList.add('show');
      });
      grp.addEventListener('mouseleave',()=>tt.classList.remove('show'));
    });
  }

  /* ════════════════════════════════════════════════
     VEHICLE ANIMATION — continuous stop/go
     
     Each vehicle has a list of intersection stop-points it passes.
     Every frame we check: is the vehicle currently within the stop-zone
     of ANY red/amber intersection on its path?
       YES → hold position (vehicle waits at stop line)
       NO  → move normally, wrap around when off screen
     
     No per-vehicle state index needed — just geometry each frame.
     "Stop zone" = vehicle is approaching and within STOP_DIST px of
     the stop-line. "Approaching" means it has NOT yet crossed the line
     (dist > 0). Once dist ≤ 0 the vehicle is past the line and moves
     freely regardless of phase.
  ════════════════════════════════════════════════ */

  /* Intersection centres in SVG coords */
  const NODE_CX = {A:200,B:460,C:740,D:200,E:460,F:740};
  const NODE_CY = {A:150,B:150,C:150,D:318,E:318,F:318};

  /* Phase per node — kept in sync by paint() */
  const nodePhase = {A:'GREEN',B:'GREEN',C:'GREEN',D:'RED',E:'RED',F:'RED'};

  /* px before centre where vehicle stops */
  const STOP_BEFORE = 22;
  /* px window before stop-line where braking begins */
  const BRAKE_DIST  = 40;

  const VEHICLES = [
    // Row 1 horizontal (y≈147-153)
    {id:'sv1', x:58,  y:147, vx: 1.5, vy:0, bx:[0,900], nodes:['A','B','C']},
    {id:'sv2', x:300, y:153, vx: 1.7, vy:0, bx:[0,900], nodes:['A','B','C']},
    {id:'sv13',x:128, y:147, vx: 1.6, vy:0, bx:[0,900], nodes:['A','B','C']},
    {id:'sv3', x:590, y:147, vx:-1.4, vy:0, bx:[0,900], nodes:['C','B','A']},
    {id:'sv4', x:810, y:147, vx: 1.2, vy:0, bx:[0,900], nodes:['A','B','C']},
    {id:'sv14',x:542, y:153, vx:-1.3, vy:0, bx:[0,900], nodes:['C','B','A']},
    // Row 2 horizontal (y≈315-321)
    {id:'sv5', x:92,  y:315, vx: 1.3, vy:0, bx:[0,900], nodes:['D','E','F']},
    {id:'sv15',x:678, y:315, vx: 1.1, vy:0, bx:[0,900], nodes:['D','E','F']},
    {id:'sv6', x:318, y:321, vx:-1.2, vy:0, bx:[0,900], nodes:['F','E','D']},
    {id:'sv7', x:610, y:315, vx: 1.3, vy:0, bx:[0,900], nodes:['D','E','F']},
    // Col 1 vertical (x≈197)
    {id:'sv8', x:197, y:74,  vx:0, vy: 1.4, by:[0,480], nodes:['A','D']},
    {id:'sv16',x:197, y:408, vx:0, vy:-1.2, by:[0,480], nodes:['D','A']},
    // Col 2 vertical (x≈457-460)
    {id:'sv11',x:457, y:398, vx:0, vy: 1.2, by:[0,480], nodes:['B','E']},
    {id:'sv9', x:457, y:235, vx:0, vy:-1.3, by:[0,480], nodes:['E','B']},
    {id:'sv18',x:457, y:450, vx:0, vy:-1.0, by:[0,480], nodes:['E','B']},
    // Col 3 vertical (x≈717-740)
    {id:'sv10',x:717, y:232, vx:0, vy: 1.2, by:[0,480], nodes:['C','F']},
    {id:'sv17',x:737, y:92,  vx:0, vy: 1.3, by:[0,480], nodes:['C','F']},
    {id:'sv12',x:717, y:398, vx:0, vy:-1.1, by:[0,480], nodes:['F','C']},
  ];

  /**
   * shouldStop(v) — returns true if vehicle must wait at a red/amber signal.
   *
   * For every intersection node on this vehicle's path:
   *   1. Skip if GREEN.
   *   2. Compute `distToLine` = signed distance to the stop-line in the
   *      direction the vehicle is travelling.
   *        > 0  →  vehicle is still approaching the stop-line
   *        ≤ 0  →  vehicle has reached or passed — never block
   *   3. Block if 0 < distToLine < BRAKE_DIST.
   */
  function shouldStop(v) {
    for (const nodeId of v.nodes) {
      if ((nodePhase[nodeId] || 'GREEN') === 'GREEN') continue;

      const cx = NODE_CX[nodeId];
      const cy = NODE_CY[nodeId];

      let distToLine;
      if (v.vx !== 0) {
        // stop-line is STOP_BEFORE px before centre, in travel direction
        const lineX  = v.vx > 0 ? cx - STOP_BEFORE : cx + STOP_BEFORE;
        distToLine   = v.vx > 0 ? lineX - v.x      : v.x - lineX;
      } else {
        const lineY  = v.vy > 0 ? cy - STOP_BEFORE : cy + STOP_BEFORE;
        distToLine   = v.vy > 0 ? lineY - v.y      : v.y - lineY;
      }

      // Only block while approaching (distToLine > 0) and close enough
      if (distToLine > 0 && distToLine < BRAKE_DIST) return true;
    }
    return false;
  }

  function startVehicleAnim() {
    (function tick() {
      VEHICLES.forEach(v => {
        if (!shouldStop(v)) {
          // Vehicle is free to move
          if (v.vx !== 0) {
            v.x += v.vx * speedMult;
            // Wrap horizontally
            if (v.vx > 0 && v.x >  v.bx[1] + 14) v.x = -14;
            if (v.vx < 0 && v.x < -14)            v.x =  v.bx[1] + 14;
          }
          if (v.vy !== 0) {
            v.y += v.vy * speedMult;
            // Wrap vertically
            if (v.vy > 0 && v.y >  v.by[1] + 14) v.y = -14;
            if (v.vy < 0 && v.y < -14)            v.y =  v.by[1] + 14;
          }
        }
        const el = document.getElementById(v.id);
        if (el) { el.setAttribute('cx', Math.round(v.x)); el.setAttribute('cy', Math.round(v.y)); }
      });
      requestAnimationFrame(tick);
    })();
  }
  function startCommPulses(){
    setInterval(()=>{
      const el=document.getElementById(COMM_IDS[commIdx%COMM_IDS.length]);
      if(el){el.style.opacity='.4';setTimeout(()=>{if(el)el.style.opacity='0';},800);}
      commIdx++;
    },3000);
  }

  /* ════════════════════════════════════════════════
     EMERGENCY VEHICLE
  ════════════════════════════════════════════════ */
  let emergencyActive=false,ambX=-50;
  const EMG_MSGS=[
    {from:'AMB-1',to:'N-01',msg:'GPS beacon — ambulance approaching',color:'#DC2626'},
    {from:'N-01', to:'N-02',msg:'PRIORITY: corridor pre-clear N-01→N-02→N-03',color:'#DC2626'},
    {from:'N-01', to:'N-04',msg:'Notifying neighbour N-04 of priority override',color:'#DC2626'},
    {from:'N-02', to:'N-03',msg:'Pre-clearing — ambulance ETA 12s',color:'#DC2626'},
    {from:'N-03', to:'ALL', msg:'Corridor fully cleared — path open',color:'#0D7A5F'},
    {from:'CHAIN',to:'ALL', msg:'Emergency clearance hashed & verified',color:'#6D28D9'},
  ];
  function forceGreen(id){
    Object.values(pairTimers).forEach(t=>clearTimeout(t));
    Object.keys(pairTimers).forEach(k=>delete pairTimers[k]);
    Object.values(countdownIntervals).forEach(t=>clearInterval(t));
    Object.keys(countdownIntervals).forEach(k=>delete countdownIntervals[k]);
    paint(id,'GREEN',liveCounts[id]||40,40,40);
    startCountdown(id,40);
  }
  function triggerEmergency(){
    if(emergencyActive) return;
    emergencyActive=true; ambX=-50;
    const btn=document.getElementById('emg-trigger-btn');
    const banner=document.getElementById('emg-banner');
    if(btn){btn.textContent='Emergency Active…';btn.disabled=true;}
    if(banner) banner.style.display='block';

    // TASK 11: POST to real backend to activate actual agent overrides
    fetch('/api/admin/emergency',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({route:['signal1','signal2','signal3'],duration_cycles:3})
    }).catch(()=>{});  // silently fall through to visual demo if backend offline

    EMG_MSGS.forEach((m,i)=>setTimeout(()=>onSwarmMsg({...m,time:ts()}),i*1400));
    const car=document.getElementById('emg-car'),ring=document.getElementById('emg-ring');
    if(car){car.setAttribute('cx',ambX);car.style.display='';}
    if(ring){ring.setAttribute('cx',ambX);ring.style.display='';}
    let cA=false,cB=false,cC=false;
    (function move(){
      ambX+=4;
      if(car) car.setAttribute('cx',Math.round(ambX));
      if(ring)ring.setAttribute('cx',Math.round(ambX));
      if(!cA&&ambX>=120){forceGreen('A');cA=true;}
      if(!cB&&ambX>=380){forceGreen('B');cB=true;}
      if(!cC&&ambX>=640){forceGreen('C');cC=true;}
      if(ambX<960){requestAnimationFrame(move);}
      else{
        emergencyActive=false;
        if(car)  car.style.display='none';
        if(ring) ring.style.display='none';
        if(banner)banner.style.display='none';
        if(btn){btn.textContent='Trigger Emergency Vehicle';btn.disabled=false;}
        onSwarmMsg({from:'SYSTEM',to:'ALL',msg:'Ambulance cleared — resuming normal cycles',color:'#0D7A5F',time:ts()});
        if(activeScenario) applyScenario(activeScenario);
      }
    })();
  }

  function ts(){return new Date().toTimeString().slice(0,8);}
  function setEl(id,v){const e=document.getElementById(id);if(e&&v!=null)e.textContent=v;}

  return {init,triggerEmergency};
})();
