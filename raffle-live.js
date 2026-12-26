// Broadcast is only a hint to re-read the authoritative raffle API.
export function subscribeRaffle(config,onChange){
 let socket=null,heartbeat=0,retry=0,attempt=0,ref=0,stopped=false,debounce=0;
 const topic='realtime:tai-raffle-live';
 const send=(event,payload={},channel=topic)=>{
  if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({topic:channel,event,payload,ref:String(++ref)}));
 };
 function reconnect(){
  clearTimeout(retry);
  if(stopped||document.hidden)return;
  retry=setTimeout(connect,Math.min(30000,1000*2**Math.min(attempt++,5)));
 }
 function connect(){
  if(stopped||document.hidden||typeof WebSocket==='undefined'||socket?.readyState<=1)return;
  try{
   const url=new URL(config.url);url.protocol='wss:';url.pathname='/realtime/v1/websocket';url.searchParams.set('apikey',config.key);url.searchParams.set('vsn','1.0.0');
   const ws=new WebSocket(url);socket=ws;
   ws.onopen=()=>{
    const payload={config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[],private:false}};
    if(config.key.startsWith('eyJ'))payload.access_token=config.key;
    send('phx_join',payload);
    heartbeat=setInterval(()=>send('heartbeat',{},'phoenix'),25000);
   };
   ws.onmessage=e=>{
    let m;try{m=JSON.parse(e.data)}catch{return}
    if(m.topic!==topic)return;
    if(m.event==='phx_reply'&&m.payload?.status==='ok'){attempt=0;onChange()}
    if(m.event==='broadcast'&&m.payload?.event==='round_changed'){
     clearTimeout(debounce);debounce=setTimeout(onChange,120);
    }
    if(m.event==='phx_error'||m.event==='phx_close'||(m.event==='phx_reply'&&m.payload?.status==='error'))ws.close();
   };
   ws.onerror=()=>ws.close();
   ws.onclose=()=>{if(socket!==ws)return;socket=null;clearInterval(heartbeat);reconnect()};
  }catch{reconnect()}
 }
 function pause(){clearInterval(heartbeat);clearTimeout(retry);clearTimeout(debounce);const ws=socket;socket=null;try{ws?.close()}catch{}}
 function visible(){if(document.hidden)pause();else{connect();onChange()}}
 document.addEventListener('visibilitychange',visible);
 connect();
 return ()=>{stopped=true;pause();document.removeEventListener('visibilitychange',visible)};
}
