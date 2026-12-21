"""Authenticated synthetic-only read-route scanner. No live integrations."""
import collections,hashlib,http.client,json,os,re,secrets,subprocess,time
from pathlib import Path
from urllib.parse import urlencode
BASE='http://coach-audit-app:3000'
HOST='coach-audit-app'
PATHS=['/coach','/billing','/lessons','/ear-training','/api/me']
KEY=secrets.token_hex(24)
stage='startup'
zap=None
def check(ok):
    if not ok: raise RuntimeError('assertion failed')
def api(component,kind,action,**params):
    conn=http.client.HTTPConnection('127.0.0.1',8090,timeout=30)
    try:
        conn.request('GET','/JSON/{}/{}/{}/?{}'.format(component,kind,action,urlencode(params)),headers={'X-ZAP-API-Key':KEY})
        response=conn.getresponse(); data=json.loads(response.read())
        if response.status!=200 or 'code' in data:
            print('ZAP API failure:',component,action,'HTTP',response.status,flush=True)
            raise RuntimeError('scanner API rejected operation')
        return data
    finally: conn.close()
def request(path,cookie,proxy=False):
    conn=http.client.HTTPConnection('127.0.0.1' if proxy else HOST,8090 if proxy else 3000,timeout=30)
    try:
        conn.request('GET',BASE+path if proxy else path,headers={'Host':HOST+':3000','Cookie':cookie,'Sec-Fetch-Site':'same-origin'})
        response=conn.getresponse(); response.read(); return response.status
    finally: conn.close()
def wait(predicate,seconds):
    end=time.monotonic()+seconds
    while time.monotonic()<end:
        if predicate():return
        time.sleep(2)
    raise RuntimeError('timed out')
try:
    cookie=Path('/audit-auth/session.txt').read_text().strip()
    independent=Path('/audit-auth/independent.txt').read_text().strip()
    check(cookie.startswith('next-auth.session-token=') and independent!=cookie)
    stage='direct authentication controls'
    for path in PATHS:
        check(request(path,cookie)==200)
    check(request('/api/me',independent)==200)
    stage='start scanner'
    env={k:v for k,v in os.environ.items() if k not in ('ZAP_AUTH_HEADER','ZAP_AUTH_HEADER_VALUE','ZAP_AUTH_HEADER_SITE')}
    zap=subprocess.Popen(['zap.sh','-daemon','-host','127.0.0.1','-port','8090','-config','api.key='+KEY],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    def ready():
        try:return bool(api('core','view','version').get('version'))
        except Exception:return False
    wait(ready,90)
    stage='configure scope'
    name='synthetic-coach-read-routes'
    ctx=api('context','action','newContext',contextName=name)['contextId']
    origin=re.escape(BASE)
    for path in PATHS:
        api('context','action','includeInContext',contextName=name,regex=origin+re.escape(path)+r'(?:\?.*)?')
    api('context','action','setContextInScope',contextName=name,booleanInScope='true')
    path_regex='(?:'+'|'.join(re.escape(p) for p in PATHS)+')'
    allowed='^'+origin+path_regex+r'(?:\?.*)?$'
    denied='^'+origin+'/(?!(?:'+'|'.join(re.escape(p[1:]) for p in PATHS)+r')(?:\?.*)?$).*'
    api('replacer','action','addRule',description='Scoped synthetic cookie',enabled='true',matchType='REQ_HEADER',matchRegex='false',matchString='Cookie',replacement=cookie,initiators='',url=allowed)
    api('replacer','action','addRule',description='Strip synthetic cookie outside scope',enabled='true',matchType='REQ_HEADER',matchRegex='false',matchString='Cookie',replacement='',initiators='',url=denied)
    stage='authenticated proxy seeds'
    for path in PATHS:
        s=request(path+'?audit_probe=control',cookie,True)
        print('Authenticated seed:',path,s,flush=True);check(s==200)
    witness=Path('/audit-witness/traffic.jsonl')
    offset=witness.stat().st_size
    stage='active scan'
    sid=api('ascan','action','scan',contextId=ctx,recurse='true',inScopeOnly='true')['scan']
    wait(lambda:int(api('ascan','view','status',scanId=sid)['status'])==100,600)
    stage='active scan witness'
    with witness.open('rb') as f:
        f.seek(offset); rows=[json.loads(line) for line in f if line.strip()]
    h=hashlib.sha256(cookie.encode()).hexdigest()
    coverage=True
    for path in PATHS:
        hits=[r for r in rows if r['pathname']==path and r['method']=='GET' and r['sessionHash']==h]
        successful=sum(r['status']==200 for r in hits)
        print('Authenticated scan witness:',path,'requests:',len(hits),'successful:',successful,flush=True)
        coverage &= successful>0
    stage='alert report'
    wait(lambda:int(api('pscan','view','recordsToScan')['recordsToScan'])==0,90)
    risks={str(i):int(api('core','view','numberOfAlerts',baseurl=BASE,riskId=i)['numberOfAlerts']) for i in range(4)}
    print('Authenticated ZAP risk counts:',risks,flush=True)
    findings=[]
    for level in ('1','2','3'):
        if risks[level]:
            found=api('core','view','alerts',baseurl=BASE,riskId=level,start=0,count=1000)['alerts']
            findings.extend({k:a.get(k) for k in ('pluginId','alert','name','risk','confidence','url','param','evidence','description','solution')} for a in found)
    Path('/audit-triage/findings.json').write_text(json.dumps(findings))
    stage='post-scan controls'
    for path in PATHS:
        for proxied in (False,True):
            s=request(path,cookie,proxied);print('Post-scan:',path,proxied,s,flush=True);check(s==200)
    check(request('/api/me',independent)==200)
    check(coverage and not any(risks[k] for k in ('1','2','3')))
    print('Authenticated read-route validation passed',flush=True)
except Exception as e:
    print('Authenticated validation failed at stage:',stage,'category:',type(e).__name__,flush=True)
    raise SystemExit(1)
finally:
    if zap:
        zap.terminate()
        try:zap.wait(timeout=20)
        except subprocess.TimeoutExpired:zap.kill()
