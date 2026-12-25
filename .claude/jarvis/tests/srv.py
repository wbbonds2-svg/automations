import http.server,sys,os,threading
J=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CDN='http://localhost:8766/npm/@huggingface/transformers@3.8.1/dist/'
CSP="default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' http://localhost:8766/npm/ blob:; connect-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:"
T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json'}
class H(http.server.BaseHTTPRequestHandler):
    cdn=False
    def log_message(self,*a):pass
    def do_GET(self):
        p=self.path.split('?')[0]
        if self.cdn:
            f=J+'/voice/'+os.path.basename(p)
        else:
            f=J+p
        if not os.path.isfile(f):
            self.send_response(404);self.end_headers();return
        b=open(f,'rb').read()
        if f.endswith('index.html'):b=b.replace(b'const inApp=()=>!!(desk&&desk.window);',b'const inApp=()=>!!(desk&&desk.window);window.__dbg=()=>({eng:engineOrder(),nv:[NV.ready,NV.device,NV.warmMs,NV.err,NV.started,NV.playing],st:S.state,sid:S.speakId,le:S.lastEngine,ls:S.lastSpoken,ac:actx&&actx.state});window.__g=()=>({NV,VX,S,XI,actx,PCCTL,LGTV,TIMERS,LAT,EARGPU,FISH,TOOLS_V5,CRM:{findLeads,addLead,updateLead},HEAR,SPOT,OUT:{draftOutreach,approveOut,rejectOut,editOut},CL:{addClient,updateClient,clientGrowth},MON:{openIncident,explainIncident,resolveIncident,noteConnFail},QNF:{qnFile,qnSave},ASK:{askQ,answerQ,qOpen,qVoiceStart,maybeDailyQ,askBlock,qMatch},consolidate,GROW:{growthPlan,planToTasks},WEB,webAsk,findLeads,learnSkill});',1)
        if f.endswith('.js') and not f.endswith('transformers.min.js'):b=b.replace(b'https://cdn.jsdelivr.net/npm/',b'http://localhost:8766/npm/')
        if f.endswith('transformers.min.js'):b=b.replace(b'https://cdn.jsdelivr.net/npm/@huggingface/transformers@',b'http://localhost:8766/npm/@huggingface/transformers@')
        self.send_response(200);self.send_header('content-type',T.get(os.path.splitext(f)[1],'application/octet-stream'))
        if self.cdn:self.send_header('access-control-allow-origin','*')
        else:self.send_header('content-security-policy',CSP)
        self.send_header('content-length',str(len(b)));self.end_headers();self.wfile.write(b)
class C(H):cdn=True
s1=http.server.ThreadingHTTPServer(('localhost',8765),H);s2=http.server.ThreadingHTTPServer(('localhost',8766),C)
threading.Thread(target=s2.serve_forever,daemon=True).start();s1.serve_forever()
