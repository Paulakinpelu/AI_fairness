(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.Fairness=api;})(typeof self!=='undefined'?self:this,function(){
function parseCSV(text){
  const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];
    if(q){if(c==='"'&&n==='"'){cell+='"';i++;}else if(c==='"')q=false;else cell+=c;}
    else if(c==='"')q=true;
    else if(c===','){row.push(cell.trim());cell='';}
    else if(c==='\n'){row.push(cell.trim());if(row.some(v=>v!==''))rows.push(row);row=[];cell='';}
    else if(c!=='\r')cell+=c;}
  row.push(cell.trim());if(row.some(v=>v!==''))rows.push(row);
  if(rows.length<2)return{headers:[],records:[]};
  const headers=rows[0];
  const records=rows.slice(1).map(r=>{const o={};headers.forEach((h,i)=>o[h]=r[i]??'');return o;});
  return{headers,records};
}
function rate(num,den){return den?num/den:null;}
function compute(records,opts){
  const{protectedCol,outcomeCol,labelCol,favourable,privileged}=opts;
  const groups={};
  for(const r of records){
    const g=String(r[protectedCol]??'').trim();if(g==='')continue;
    groups[g]??={group:g,n:0,favourable:0,tp:0,fn:0,fp:0,tn:0,labelled:0};
    const s=groups[g];s.n++;
    const predFav=String(r[outcomeCol]).trim()===String(favourable).trim();
    if(predFav)s.favourable++;
    if(labelCol){
      const actualFav=String(r[labelCol]).trim()===String(favourable).trim();
      s.labelled++;
      if(predFav&&actualFav)s.tp++;else if(!predFav&&actualFav)s.fn++;
      else if(predFav&&!actualFav)s.fp++;else s.tn++;
    }
  }
  const list=Object.values(groups).map(s=>({...s,
    selectionRate:rate(s.favourable,s.n),
    tpr:rate(s.tp,s.tp+s.fn),fpr:rate(s.fp,s.fp+s.tn),
    accuracy:rate(s.tp+s.tn,s.labelled)}));
  const priv=list.find(g=>g.group===String(privileged));
  const others=list.filter(g=>g!==priv);
  const comparisons=priv?others.map(g=>({
    group:g.group,privileged:priv.group,
    disparateImpact:(g.selectionRate!=null&&priv.selectionRate)?g.selectionRate/priv.selectionRate:null,
    statisticalParityDifference:(g.selectionRate!=null&&priv.selectionRate!=null)?g.selectionRate-priv.selectionRate:null,
    equalOpportunityDifference:(g.tpr!=null&&priv.tpr!=null)?g.tpr-priv.tpr:null,
    averageOddsDifference:(g.tpr!=null&&priv.tpr!=null&&g.fpr!=null&&priv.fpr!=null)?((g.tpr-priv.tpr)+(g.fpr-priv.fpr))/2:null
  })):[];
  return{groups:list,comparisons,total:records.length};
}
function interpret(c){
  const msgs=[];
  if(c.disparateImpact!=null){
    if(c.disparateImpact<0.8)msgs.push(`Disparate impact ${c.disparateImpact.toFixed(2)} is below the 0.80 four-fifths guide: group "${c.group}" receives the favourable outcome at a materially lower rate than "${c.privileged}". Investigate before deployment.`);
    else if(c.disparateImpact>1.25)msgs.push(`Disparate impact ${c.disparateImpact.toFixed(2)} is above 1.25: group "${c.group}" receives the favourable outcome at a materially higher rate than "${c.privileged}". Check whether this reflects a legitimate difference or bias in the other direction.`);
    else msgs.push(`Disparate impact ${c.disparateImpact.toFixed(2)} is within the 0.80-1.25 guide range on this measure alone. That is not proof the system is fair.`);
  }
  if(c.statisticalParityDifference!=null)msgs.push(`Statistical parity difference ${c.statisticalParityDifference.toFixed(3)} means the favourable-outcome rate differs by ${Math.abs(c.statisticalParityDifference*100).toFixed(1)} percentage points.`);
  if(c.equalOpportunityDifference!=null)msgs.push(`Equal opportunity difference ${c.equalOpportunityDifference.toFixed(3)} compares true-positive rates among people who truly qualify; values near 0 are more even.`);
  msgs.push('Small groups give unstable rates. Fairness metrics can conflict; review data quality, labels, legitimate factors and legal context with domain experts.');
  return msgs;
}
return{parseCSV,compute,interpret};
});
