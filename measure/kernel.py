"""Builds one Kaggle script from this folder. Usage: python3 measure/kernel.py dev|final <questions per model> <output file>"""
import base64, io, os, sys, tarfile
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
buf = io.BytesIO()
with tarfile.open(fileobj=buf, mode="w:gz") as tar:
    for src, dst in [("measure/run.py", "run.py"), ("measure/page.mjs", "page.mjs"), ("measure/front.json", "front.json"), ("measure/pages.json", "pages.json"), (f"measure/questions-{sys.argv[1]}.json", "questions.json"),
                     ("data/notices.mjs", "data/notices.mjs"), *[(f"src/{f}.mjs", f"src/{f}.mjs") for f in ("answers", "verdict", "words")]]:
        tar.add(os.path.join(root, src), dst)
body = '''import base64, io, json, os, subprocess, sys, tarfile, threading, time, urllib.request
W = "/kaggle/working"; LIMIT = %d
def sh(c):
    r = subprocess.run(c, shell=True, capture_output=True, text=True); print(c[:100], r.returncode, (r.stdout + r.stderr)[-300:], flush=True); return r
tarfile.open(fileobj=io.BytesIO(base64.b64decode("%s"))).extractall("/tmp/q")
sh("nvidia-smi --query-gpu=name --format=csv; mkdir -p /tmp/s; tar xzf $(find /kaggle/input -name 'llama-server-t4.tgz' | head -1) -C /tmp/s")
sh("pip install -q --target /tmp/node nodejs-wheel-binaries==24.19.0")
node = subprocess.run("find /tmp/node -path '*bin/node' | head -1", shell=True, capture_output=True, text=True).stdout.strip(); print("node", node); assert node
sys.path.insert(0, "/tmp/q"); import run
HF = "https://huggingface.co/"
MODELS = [("granite-4.0-micro-3B", HF + "ibm-granite/granite-4.0-micro-GGUF/resolve/main/granite-4.0-micro-Q8_0.gguf", False, 0), ("Qwen3.5-4B", HF + "unsloth/Qwen3.5-4B-GGUF/resolve/main/Qwen3.5-4B-Q8_0.gguf", True, 1)]
def go(name, url, off, gpu):
    if sh(f"curl -sSfL --retry 5 -o /tmp/{name}.gguf {url} && ls -l /tmp/{name}.gguf").returncode: print("STOP download", name); return
    port = 8080 + gpu
    srv = subprocess.Popen(f"CUDA_VISIBLE_DEVICES={gpu} /tmp/s/llama-server -m /tmp/{name}.gguf -ngl 99 -c 65536 -np 2 -fa on --jinja --host 127.0.0.1 --port {port}", shell=True, stdout=open(f"{W}/{name}-server.log", "w"), stderr=subprocess.STDOUT)
    t = time.time()
    while True:
        try: urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=5); break
        except Exception:
            if srv.poll() is not None or time.time() - t > 600: print("STOP server", name); return
            time.sleep(2)
    try: run.run(name, f"http://127.0.0.1:{port}", off, node, LIMIT, f"{W}/{name}.json", 2)
    finally: srv.terminate()
threads = [threading.Thread(target=go, args=m) for m in MODELS]
[t.start() for t in threads]; [t.join() for t in threads]
print("DONE", os.listdir(W))
''' % (int(sys.argv[2]), base64.b64encode(buf.getvalue()).decode())
open(sys.argv[3], "w").write(body)
print(len(body), "bytes")
