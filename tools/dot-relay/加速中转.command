#!/Library/Frameworks/Python.framework/Versions/3.14/bin/python3
import getpass, hmac, json, re, ssl, time, urllib.request, urllib.parse
class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,url):
        u=urllib.parse.urlsplit(url)
        if (u.scheme,u.netloc,u.path)!=('https','script.googleusercontent.com','/macros/echo'):
            raise ValueError('部署权限不正确')
        return super().redirect_request(req,fp,code,msg,headers,url)
def sign(k,s):
    return hmac.digest(k.encode(),s.encode(),'sha256').hex()
def main():
    print('Dot 云端加速 · 关闭此窗口恢复每分钟检查。请先在网站开启预览或自动转发。')
    url=input('Apps Script 部署网址：').strip()
    if not re.fullmatch(r'https://script\.google\.com/macros/s/AKfy[\w-]{30,180}/exec',url,re.ASCII):
        return print('地址无效')
    key=getpass.getpass('输入 ADMIN_KEY（不会显示或保存）：').strip()
    if not re.fullmatch('[a-f0-9]{64}',key):return print('密钥格式无效')
    tick=sign(key,'dot-tick')
    del key
    op=urllib.request.build_opener(Redirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile='/etc/ssl/cert.pem')))
    while True:
        start=time.monotonic()
        data=json.dumps({'ts':int(time.time()*1000),'op':'tick'})
        payload=json.dumps({'data':data,'mac':sign(tick,data)}).encode()
        try:
            with op.open(urllib.request.Request(url,payload,{'Content-Type':'text/plain'}),timeout=25) as res:
                x=json.loads(res.read(4096))
            if x.get('mode') not in ['live','preview']:
                return print('云端已暂停或验证未通过，请在管理页检查。')
            print(time.strftime('%H:%M:%S'),'仅预览' if x['mode']=='preview' else '自动转发','检查异常' if x.get('error') else '已同步')
        except Exception:
            print('暂时无法连接，30 秒后重试')
            time.sleep(30)
        time.sleep(max(0,10-time.monotonic()+start))
if __name__=='__main__':
    try:main()
    except KeyboardInterrupt:pass
