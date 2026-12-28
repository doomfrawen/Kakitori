// Center the whole character, preserving relative stroke sizes and positions.
function normAll(strokes){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const s of strokes) for(const [x,y] of s){
    x0=Math.min(x0,x); y0=Math.min(y0,y); x1=Math.max(x1,x); y1=Math.max(y1,y);
  }
  const scale=Math.max(x1-x0,y1-y0,1e-3), cx=(x0+x1)/2, cy=(y0+y1)/2;
  return strokes.map(s=>s.map(([x,y])=>[(x-cx)/scale+.5,(y-cy)/scale+.5]));
}
function sdist(a,b){
  let sum=0;
  for(let i=0;i<a.length;i++) sum+=Math.hypot(a[i][0]-b[i][0],a[i][1]-b[i][1]);
  return sum/a.length;
}
function compareStrokes(user,ch,strictness=S.set.strictness){
  const tpl=tplPts(ch), need=tpl.length;
  if(!user.length) return {pass:false, marks:null, msg:t('cmp.model',{strokes:tn('strokes',need)})};
  if(user.length!==need) return {pass:false, marks:null, msg:t('cmp.count',{strokes:tn('strokes',need),n:user.length})};

  const gentle=strictness!=='standard' && strictness!=='strict';
  const tolerance=gentle ? .19 : strictness==='strict' ? .095 : .14;
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  function length(s){
    let total=0;
    for(let i=1;i<s.length;i++) total+=dist(s[i],s[i-1]);
    return total;
  }
  // Smooth after sampling by distance so slow turns don't get extra weight.
  // Preserve the starting point and finishing flick.
  function smooth(s){
    return s.map((p,i)=>i===0 || i===s.length-1 ? p :
      p.map((v,k)=>(s[i-1][k]+2*v+s[i+1][k])/4));
  }
  const valid=user.map(s=>s.length>1 && s.every(([x,y])=>Number.isFinite(x) && Number.isFinite(y)) && length(s)>=2);
  const samples=user.map((s,i)=>valid[i] ? resample(s,N_PTS) : []);
  // A tap has no usable geometry. Leave it out of both bounding boxes so
  // it doesn't cause every correctly drawn stroke to be marked wrong.
  const T=normAll(tpl.map((s,i)=>valid[i] ? s : [])), U=normAll(gentle ? samples.map(smooth) : samples);
  if(gentle){
    // Allow a somewhat narrower or wider character, without stretching
    // individual strokes into the right place or flattening a curved kana.
    for(const axis of [0,1]){
      const span=strokes=>2*Math.max(0,...strokes.flat().map(p=>Math.abs(p[axis]-.5)));
      const drawn=span(U), model=span(T);
      if(Math.min(drawn,model)<.15) continue;
      const factor=Math.max(.8,Math.min(1.25,model/drawn));
      for(const s of U) for(const p of s) p[axis]=.5+(p[axis]-.5)*factor;
    }
  }

  // Height of the largest turn away from the line joining both ends.
  function bend(s){
    const a=s[0], b=s[s.length-1];
    const heights=s.map(([x,y])=>Math.abs((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0])));
    return Math.max(...heights)/Math.max(dist(a,b),1e-3);
  }
  function area(s){
    let twice=0;
    for(let i=0;i<s.length;i++){
      const a=s[i], b=s[(i+1)%s.length];
      twice+=a[0]*b[1]-a[1]*b[0];
    }
    return twice/2;
  }
  function center(s){
    return [0,1].map(axis=>s.reduce((sum,p)=>sum+p[axis],0)/s.length);
  }
  const costs=U.map((s,i)=>T.map((ref,j)=>valid[i] && valid[j] ? sdist(s,ref) : Infinity));
  const marks=[];
  let msg='';
  for(let i=0;i<need;i++){
    const s=U[i], ref=T[i], size=length(ref), ratio=valid[i] ? length(s)/size : 0;
    const limit=tolerance*(size<.3 ? (gentle ? 1.25 : 1.45) : 1);
    const n=i+1, own=costs[i][i], other=costs[i].indexOf(Math.min(...costs[i]));
    let error='';
    if(!valid[i] || length(user[i])>3.5*length(samples[i])){
      error=t('cmp.off',{n});
    }else if(other!==i && costs[i][other]<limit && costs[i][other]+.025<.75*Math.min(own,costs[other][other])){
      // Both positions must be a poor match before accusing a learner of
      // swapping two nearby marks, especially the two dakuten.
      error=t('cmp.order',{n,m:other+1});
    }else if(ratio<.28 || ratio>(size>.9 ? 1.85 : 2.4)){
      error=t('cmp.off',{n});
    }else{
      // Check direction in stroke-local coordinates. Even a completely
      // reversed short stroke can fit inside the whole-character tolerance.
      const a=normAll([s])[0], b=normAll([ref])[0];
      const ring=dist(b[0],b[b.length-1])<.03;
      const shape=sdist(a,b);
      if(ring){
        // A handakuten can start anywhere around the circle. Check for one
        // compact loop in the right place, using signed area for direction.
        if(Math.abs(area(a))<.045*length(a)**2 || dist(a[0],a[a.length-1])>.7 ||
            dist(center(s),center(ref))>=limit) error=t('cmp.off',{n});
        else if(area(a)*area(b)<0) error=t('cmp.dir',{n});
      }else if(sdist(a.slice().reverse(),b)<.75*shape){
        error=t('cmp.dir',{n});
      }else if(own>=limit || shape>.3 || (size>.9 && bend(b)>.23 && bend(a)<.08)){
        error=t('cmp.off',{n});
      }
    }
    marks.push(!error);
    if(!msg) msg=error;
  }
  if(msg) return {pass:false,marks,msg};
  return {pass:true,marks,msg:need>1 ? t('cmp.allright',{n:need}) : t('cmp.oneright')};
}
