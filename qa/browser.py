"""Local synthetic sessions only. Run at repository root. Uses a temporary copy and reserved .invalid host."""
import json,sys,uuid
from playwright.sync_api import sync_playwright
from pathlib import Path
import http.server,threading,tempfile,shutil,re
from functools import partial
folder=tempfile.TemporaryDirectory()
for f in Path('.').iterdir():
 if f.is_file() and f.suffix in ('.html','.js','.webmanifest','.woff2','.css','.svg','.png'):
  shutil.copy(f,folder.name)
app=Path(folder.name)/'app.js'
app.write_text(re.sub('https://[a-z0-9]+[.]supabase[.]co','https://fitlog.invalid',app.read_text()))
assert 'https://fitlog.invalid' in app.read_text()
index=Path(folder.name)/'index.html'
index.write_text(index.read_text().replace('https://*.supabase.co','https://fitlog.invalid'))
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=folder.name))
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%s/'%server.server_port
accounts={};proofs={};records={};writes=[];errors=[];fake='test-only-password'
def route(r):
 req=r.request
 path=req.url.split('?')[0].split('/')[-1]
 user=req.headers.get('authorization','').replace('Bearer ','')
 cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,prefer,cache-control,pragma','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'}
 def send(obj):r.fulfill(json=obj,headers=cors)
 if req.method=='OPTIONS':return r.fulfill(status=204,headers=cors)
 if path in ('signup','recover'):return send({})
 if path=='token':
  email=req.post_data_json['email']
  uid=accounts.setdefault(email,str(uuid.uuid4()))
  return send(dict(user=dict(id=uid,email=email),access_token=uid,refresh_token='test',expires_in=3600))
 assert user in accounts.values(),path
 if path=='fit_verified':return send(True)
 if path=='pulse_allowed':return send(user==accounts.get('one@example.invalid'))
 if path=='fit_vaults':
  if req.method=='POST':
   assert user not in proofs
   proofs[user]=req.post_data_json
   return send(True)
  return send([proofs[user]] if user in proofs else [])
 if path=='fit_entries':
  rows=records.setdefault(user,{})
  if req.method=='POST':
   for item in req.post_data_json:
    assert set(item)=={'id','stamp','box','owner_id'} and item['owner_id']==user
    writes.append(item)
    rows[item['id']]=item
   return send(True)
  return send(list(rows.values()))
 if path=='fit_totals':return send(dict(vaults=2,active=2))
 if path=='fit_delete_self':return send(True)
 if path=='logout':return send(True)
 if path=='pulse_records':return send([dict(id='old',stamp=123,deleted=False,payload=dict(type='Weight',date='2025-01-01',time='11:00',kg=72))])
 raise Exception(path)
with sync_playwright() as pw:
 engine=getattr(pw,sys.argv[1] if len(sys.argv)>1 else 'chromium')
 b=engine.launch(executable_path='/usr/bin/chromium' if engine.name=='chromium' else engine.executable_path)
 def device():
  c=b.new_context(service_workers='block' if engine.name=='webkit' else 'allow',viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
  c.route('https://fitlog.invalid/**',route)
  p=c.new_page();p.set_default_timeout(12000)
  p.on('pageerror',lambda e:errors.append(str(e)) or print(e))
  p.add_init_script("sessionStorage.fitlogAsked='1'")
  p.goto(url)
  if engine.name=='chromium':p.evaluate('navigator.serviceWorker.ready')
  return p
 def unlock(p,secret):
  p.fill('input[name=secret]',secret);p.click('#signin .primary')
 def login(p,name,secret=None):
  p.fill('[name=email]',name+'@example.invalid');p.fill('[name=password]',fake);p.click('#signin .primary')
  if not secret:
   secret=p.inner_text('code')
   assert secret not in json.dumps(proofs)
   p.check('input[type=checkbox]')
  unlock(p,secret);p.wait_for_selector('nav')
  p.wait_for_selector('#state:text("Synced")')
  return secret
 a=device()
 a.click('#create');a.fill('[name=email]','one@example.invalid');a.fill('[name=password]',fake);a.check('input[type=checkbox]');a.click('#signin .primary')
 a.wait_for_selector('#create')
 k=login(a,'one')
 a.evaluate("save([{type:'Weight',kg:72.63,id:'same-id',note:'private marker'}])")
 a.wait_for_selector('#state:text("Synced")')
 assert len(writes)==1
 assert 'private marker' not in json.dumps(writes)
 raw=a.evaluate("""async()=>new Promise(resolve=>{const q=db.transaction('records').objectStore('records').getAll();q.onsuccess=()=>resolve(JSON.stringify(q.result))})""")
 assert 'private marker' not in raw and 'same-id' not in raw
 assert a.evaluate("async()=>{try{await vault.unpack({...JSON.parse("+json.dumps(raw)+")[0],stamp:1});return false}catch{return true}}")
 print('signup, key confirmation, encrypted storage and upload, tamper rejection OK')
 a.context.set_offline(True)
 a.evaluate("save([{type:'Weight',kg:73.5,id:'same-id'}])")
 if engine.name=='chromium':
  a.reload();unlock(a,'A'*43);a.wait_for_selector('[role=alert]:not(:empty)');assert not a.locator('nav').count()
  unlock(a,k);a.wait_for_selector('nav')
 assert a.evaluate("records('Weight')[0].kg===73.5")
 a.context.set_offline(False);a.evaluate('sync()');a.wait_for_selector('#state:text("Synced")')
 a.evaluate('sync()');assert len(writes)==2
 print('offline edit, retry and dedup OK')
 second=device();login(second,'one',k)
 assert second.evaluate("records('Weight')[0].kg===73.5")
 other=device();k2=login(other,'two')
 assert other.evaluate('records().length===0')
 other.evaluate("save([{type:'Weight',kg:55,id:'same-id'}])");other.wait_for_selector('#state:text("Synced")')
 assert writes[-1]['id']!=writes[0]['id']
 a.evaluate("save([{id:'same-id',deleted:true}])");a.wait_for_selector('#state:text("Synced")')
 second.evaluate("sync()");assert second.evaluate("records().length===0")
 assert other.evaluate("records('Weight')[0].kg===55")
 print('second device, separate vaults, deletion sync OK')
 a.on('dialog',lambda d:d.accept())
 a.evaluate('importLegacy()');assert a.evaluate("records('Weight')[0].kg===72")
 assert not errors,errors
 print('legacy import OK')

 a.evaluate('serviceTotals()');assert 'Private vaults' in a.inner_text('dialog')
 other.on('dialog',lambda d:d.accept())
 other.evaluate('removeAccount()')
 other.fill('dialog [name=password]',fake);other.fill('dialog [name=confirm]','DELETE')
 other.click('dialog .primary');other.wait_for_selector('#create')
 assert other.evaluate('!localStorage.fitlogVaultSession')
 print('stats and account deletion UI OK')
