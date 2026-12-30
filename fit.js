const D=require('fs').readFileSync('d.txt','utf8').trim().split('\n').map(JSON.parse);
const fit=R=>{const k=R[0].length-1,A=[...Array(k)].map((_,i)=>[...Array(k+1)].map((_,j)=>R.reduce((s,r)=>s+r[i]*r[j<k?j:k],0)));
for(let i=0;i<k;i++){for(let j=i+1;j<k;j++){const f=A[j][i]/A[i][i];A[j]=A[j].map((v,c)=>v-f*A[i][c])}}
const w=Array(k);for(let i=k-1;i>=0;i--)w[i]=(A[i][k]-w.slice(i+1).reduce((s,v,j)=>s+v*A[i][i+1+j],0))/A[i][i];return w};
const n=D.length*.75|0,w=fit(D.slice(0,n)),T=D.slice(n),p=r=>w.reduce((s,v,i)=>s+v*r[i],0);
const res=T.map(r=>r[7]-p(r)).sort((a,b)=>a-b),q=x=>res[x*res.length|0].toFixed(1);
console.log(D.length,w.map(x=>x.toFixed(1)).join(' '),'mediaPunti',(D.reduce((s,r)=>s+r[7],0)/D.length).toFixed(1),'residui q25/50/75',q(.25),q(.5),q(.75));
