#!/usr/bin/env bash
(
set -euo pipefail
umask 077
cd /home/runner/workspace
MMHB_CHECK_PATH="$(python3 - <<'PY'
import base64, gzip, hashlib, json, os, pathlib, subprocess, sys, tempfile

gate = 'WRAPPER_SOURCE_IDENTITY'
try:
    root = pathlib.Path('/home/runner/workspace')
    if pathlib.Path.cwd().resolve() != root or root.resolve() != root:
        raise ValueError('root differs')
    if json.loads((root/'package.json').read_bytes()).get('name') != 'mymentalhealthbuddy':
        raise ValueError('project differs')
    env = dict(os.environ, GIT_OPTIONAL_LOCKS='0',
               GIT_NO_LAZY_FETCH='1', GIT_TERMINAL_PROMPT='0')
    for key in ('GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR'):
        env.pop(key, None)
    def git(*args):
        return subprocess.check_output(
            ['git','--no-optional-locks','-c','core.fsmonitor=false',*args],
            cwd=root, env=env, stderr=subprocess.PIPE, timeout=15).decode()
    if git('rev-parse','HEAD').strip() != 'ed35be885b6dd1d99d2a744455c67dbdd2970af1':
        raise ValueError('commit differs')
    if git('branch','--show-current').strip() != 'mmhb/deploy-ed35be885b6d':
        raise ValueError('branch differs')
    gate = 'WRAPPER_CHECKOUT_NOT_CLEAN'
    status = git('status','--porcelain=v1','--untracked-files=all')
    uploaded = root/'MMHB-Login-Account-Check.mjs'
    if status not in ('', '?? MMHB-Login-Account-Check.mjs\n'):
        raise ValueError('unexpected changes')
    gate = 'WRAPPER_DIAGNOSTIC_DIGEST'
    encoded = """
H4sIAAAAAAACA61Ze3PbxhH/X5/iknoKoCEhvh9ylZQmIYs1RbIkZcd1VPiAO5CIQYAFQMmqRt+9u3cHCKAox51p
MonE4+7e3j5++9CffjjdJ/Gp44enPLwlYcT4yekpWXDKqlEY3BPm03UYJX5CvCgmV1eXb7SExPzW53eckR1Nkrso
ZtUgWvshoa4b7cOUuFGYxtRNTZQ1jXIy4iPvv/c8STmrkFse+56Pv8U83cch/gaXuBsarjkzT/ztLopTAswcfnhx
tCUaangmT06TNPbdVHudET4QN+Y05Zc02ZDHIoMb3+/SqEjJv3L3wg/48j50D2g3fsDsXRy5PEmKLCCbZSyoMg12
NN3IT0GS0vS5LC95rt0CDODHvEy4jdg+4OXbkii4PSDDC59LHIcpjz3qHhCjvoEf8lN4y9ZPeEkXlLSK8DnXi0mZ
bx8HQHnCvwpS8GWSksFwOLuerux/XFuLj+ScfD4hZGlNrOEKfiFEuF3/i0EuxpOVtSD6h0trYRG+pX4A1K/qxtmZ
D1queUwGSzA+BIe9pam74UmlJKFE59KE236Y8DDxU/+WH7LQgCcu150oCuwo1rMwszcYAOMlmc5WZHo9mZDBdEQC
Hq7TTZnIID+TmiGkkZd1rxCPBgk3UKWcHezi+et9DEF7XJutR20eUifgzPg+2QUOEHmxmF2RPQR6Ah8kXxDd8VgX
3IZgP/n85ChvH7qpH4XEDUBH37sfyGzU4+jOIA8gRKYNfiZ//jNJ73c88gh+Oj8/J1rk/M4hm4zXJ0Q5XbgJ7gES
s+SyJxIvChjggKR5yV2vn+6e7rcOj00/GUsv60KugfrI234+B4d8i0HeKDjU5cAipRTYnh5nHvGYfDA6itNQe4Gv
4I0j9L5H9Ozx56izwjCiZakCwWdfwG8jezy1Za5YI3s0WA3eDJaWlglRzyb1JwnWr4Phyp7M3gJjJm1w9Wb89nq8
+njAWL48swipi5j8hWhDuMt+P1iMByjkmTBBdgZXXg3GE1sQj8YXF9ZiaWP82fPBcvlhthgpbSaz2bvruVBB3fiC
hbPrsxvnC2tp4c9M3nA2vQAdFtYo1+FFWrRkgf71yWMe9DRBzM1DH4JvB0GcRb4b+DxMK0RlzMMzP6tERO9iMQnX
mohEPDUlXpC/npNGu12MkScmSQiMW90w02iC6TmEJNBFeJ7+67flT3+D/34z4X+vTs0U6p7KXiEv4Clx+HofQv4I
FMgOAfv3QYqf0vheqA2X31Ef0Fi8yIQSGt/r2hsLnEIW1mBEZtPJRxmZJJeZxnv+WoETJivkovsFzo+JWl7OPgAD
DRMqTGlj9bCxBcikytebUL1ooAtRJjg/+cX8VLv5xTzKWgFUCXP+57f+uLRWZDIbDiYE6yffwld26m95tEfc0dqJ
9uN3cQeR+6XIWH9ilE/POpOjjy8Vtwr5JFx0c+zZSox6uIyQCqRu8SoBqKRICQaSBNKv8O2DKjkKqn2XouHOjkJ3
RdGKfL+SiHr2HJMzMgTh8RMGlxi+XU8l73sa+zTMUiiZg85gqW/zA+C8qE8GDsMcG44oL7KpDoDxEmCfkXAfBJlM
gGZLIvMfySqCeFHGIzoEuh4/pEGQpRiiqsgd42iKLGaTyZvB8J0M6McCBqp0BViSIWD9Opdof4mpCfHIWbPt8F6v
7XQYq7N+nzVot9Vqtdtup8scxhr9bo16dcC2AwlvFoPp8BJlbLcb55TxXRDdV4vycp75eLpUsaVBzEJ3fRpDPvDk
lO7Tjbn9PdEAZT3WYn3WdT232+aNpud2aozxNvPa9Wbf85y65/YaHdps9qjrNd2+63bdhkcd2nJ5s9NwtUpB/tZn
LOB3NOanMeTvxN/6aXaR06M9QE5ea1JW63WbvN11+rTR4LTRaTGPu7RPe26v3fbcFvxLKe/zTpe36rzed9rdVuki
5pwmSSBjKLug7bJmy+l1ah1Itm6/WWt2Op1+v0bbbQfENUFyp+s0W7TW4LV+t8mo69RYx203W7wDTypdQHe7XPEW
KN2jnLq1pud53Z7Xcpx+s+HUmm3KaL/WZpTV251Oo9/jPafZbnb77a4L14J9aqz7ooXk5DNm2UXdToN3WZOxTg9+
9Knb582WW+/XGt1eq9ZtuT0Hbq61ay3u1FuU0jalrOf1mn1wCes34KLHzPnJhoLvnfsUE+DnwiCka/BVo93RDHO/
Y3CoCyLDZP4a65G24V8xorHuIH7f8rdAhAG3nF0vhpY9HkExhl7BHohWZmW9Xcg25OSg+AJqhrqsshkSRqJ9LExK
upqrTPeO6UahqiqARRaoGqebaAsG24chmBCw4Euyg/Gm1Kn9kEmCudWczkaWPZuvxrPpstDArv3UgqkWcoKYpllg
qJC345ViGEygrRm+W4JDapr8YjqzJ4N/frQvrNXwEs7r6hxa+KsxMsyhN5qvBIeEEhyOdXnpF35PoLX4pCHHaLwA
XvErtDLv7NXCsrKD8XRk/WrDZJCfDGdXV7OpYLoxCOPgE64e8QnE3pReBs/S4VU0XicGurw40eoaEIDUT1q1GkbV
aIcOokEV62SCt1Vd/L8bxdz0km0U+mkUn4seBM6V1BsJlTBl3gmcRc+A7c6URhWiCu4ZqdfgnwrUcOZHZ3Cpvw5B
Mt6w83fipzq5IY8F9yQh3SUbESO6eIIucXgD/YO4Rddiflvd0ViopSGaathoLUWvhj2XaL2kng50IO5G8ckP4qVV
uOKu6u7jGLD8ZXZsQPaJYpcfJDv0mS4PILbPb+vyZC+2G184q3pg7+QcSkhJrhIY7YERJM7EYGXihG0Bp88TXR2B
TxMdYdswt3Snh3TL0Qyf8JcKprRe3DnoaiWgkgSJDMO4McR9Rbs6HMIRUzgzsP480SSNiaaulOvVi7TSppXD2vQi
vTQiWEx7TvL35WxqCsd+64kaZP0Xuubm7wn2kYZhSsto23tsFWkA6gfpxtkzptrUQh4qK+788AbzUZmcKw8Iqxuq
8KtZFpQQcPXMysVOUM9XPToyGDCaovay5f/h+ZfL+60TBb478cMvCvEOMa+Ij4KtInQ5RpuZVsaWeOKNeOMxYgwg
Gc6QARC6n189lDz9ePbqASU8foYYyoU8nhwR8x1OEuCSe0rmgOZ0odOp91zPod1aj3Uct1VnjZZHG069x2oMjnnf
9WoOh3rd6LZ7HUqhNnehRap36/WGCp1SXRIt/xMWj6fz65VWqAwZziMcheCB1eoj+qZwDKAlzwtJk/J4i90g3HCw
VdMfYK7cIc6VJFcIiDk8xvnjMR/uxCBRHuOy1Y8uO8zsVlO0BgDSuqY6b0Wpg1VBqVw7HKtek5BDbwFgDMeE5i22
AQXJMI7Oowft7tO9bhCJ7wtu14/Mv98xzz7zE2TYajCZ4NLDmltQ7KbDsbUUbUS2BbGt6fvxYja9ghZDe/JFrFak
5+WV6R+gg9xKSEqNRSnUKoBlOUTocuN5dpDdmimIKgS4OHgSJ2blv4Ngwi4j1/p6MTkSl8vVYjxcPb1tNVkW3vRA
1jydR0m6BhWgkQ256JpkzagUv1xmjS54LJtX5d5WL21tD83xUqsMIbGJuVcsvAmG4LEr9eedkuitwE8QXHDO9kJt
rWwlFAgRAj/MmCPOXoc4c0Sx/x+1IEPLGkVrDMVsJZ6YO223Lq4f5fQF34f8TpHrOV6XzHf2Ldu+7EJVp5OgUpC4
kk3NlR8EfpK3NmIEtPOGp4uHT1VXjomYvDyOoxigVvYzD8WqzNQ6HusyT9U1uiLMy1AUcDOI1jBtWsvryepcIz8R
USzlfsr37sFFWa8CITebz62RhltkP4BJGc7yJ47Gg7fT2XI1HkICDkaT8RQbTcgoBtr60OvNY9y1Q6slGj94jCoi
ucG+QvFoSOyokCZawvjmiqqUDrkew9l0CkUHWm3tyC5HWV7PClhJBq62bFxt2aUdjXawTlE58q3l37F5X2he1oaH
LANDXIek7obowqcGUv7R++zhZIarXZJucAskGHNhAadx5vUsFtSjlSKy6DLOd5YsvHn7VlE93XeqNry0hu9m12qV
ung/kMZ/rtbjyfdHXalLPuIZcSmOMPOJtcJIk03KMNpufUiZUuchMw+QRroQaN1oh8GLQ9JyPoCxMzPva5i1RtfS
vLnJ85kUV8PvrcX4YoxZcFJcOK3EXxlVcFdIvp84OEecwnyQK7jl3nU5JEj+vbT2SzlTITBRUwdK7IfYT7HZV8di
PwqeFuszgGUma4vEDEOsinDblGUajFu3n+o3iKES6c0tT6m5j+We+TjsHzBnMJ8P4LlTcawUw/voHP+AW0XfVdF3
VbHVryoPVoUHJQLLWd4UYVbCKPzjMFUxlEAY4s7dDfaMw08vphAvUCAAiIgvLOb5HMjwj7pPJjT/L2DHGUb7WSHy
/2dsG0YM06XxWiH548l/AeWFqkMPHwAA
"""
    raw = gzip.decompress(base64.b64decode(''.join(encoded.split()), validate=True))
    expected = '22d43603d084fe55aea5d7c1ec9e980d7aba77ba94534b2af966177aa3bbba61'
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError('diagnostic differs')
    has_upload = status != ''
    if has_upload:
        if uploaded.is_symlink() or not uploaded.is_file() or uploaded.resolve() != uploaded:
            raise ValueError('upload path differs')
        if uploaded.read_bytes() != raw:
            raise ValueError('upload differs')
    gate = 'WRAPPER_EVIDENCE_PATH'
    git_dir = root/'.git'
    evidence = git_dir/'mmhb-review-evidence'
    if git_dir.is_symlink() or not git_dir.is_dir() or git_dir.resolve() != git_dir:
        raise ValueError('git directory differs')
    if evidence.exists() or evidence.is_symlink():
        if evidence.is_symlink() or not evidence.is_dir() or evidence.resolve() != evidence:
            raise ValueError('evidence path differs')
    else:
        evidence.mkdir(mode=0o700)
    gate = 'WRAPPER_RESTORE'
    directory = pathlib.Path(tempfile.mkdtemp(prefix='login-account-shell-', dir=evidence))
    target = directory/'MMHB-Login-Account-Check.mjs'
    if has_upload:
        os.rename(uploaded, target)
    else:
        descriptor = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, 'wb') as stream:
            stream.write(raw)
    if hashlib.sha256(target.read_bytes()).hexdigest() != expected:
        raise ValueError('restored diagnostic differs')
    if git('status','--porcelain=v1','--untracked-files=all') != '':
        raise ValueError('checkout differs after restore')
    print(target)
except Exception:
    print('RESULT='+json.dumps({'status':'STOPPED','failedGate':gate,
                               'credentialsPrinted':False}), file=sys.stderr)
    sys.exit(2)
PY
)"
env -u NODE_OPTIONS node "$MMHB_CHECK_PATH"
)
