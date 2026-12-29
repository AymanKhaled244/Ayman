"""koran-ohr-v1.safetensors → ONNX int8, Ein- und Ausgaben wie ears-tajweed-int8-v1.onnx. Aufruf: to_onnx.py ein.safetensors aus.onnx modeling-ordner"""
import sys, torch, numpy as np, onnx, os, re, inspect
from transformers import WhisperConfig
from transformers.models.whisper.modeling_whisper import WhisperEncoder, WhisperEncoderLayer
from safetensors.torch import load_file
from onnxruntime.quantization import quantize_dynamic, QuantType
src, out, mod = sys.argv[1:4]
code = open(f'{mod}/modeling.py').read()
if 'layer_head_mask' not in inspect.signature(WhisperEncoderLayer.forward).parameters: code = code.replace(', layer_head_mask=None', '')
ns = {'__name__': 'modeling'}; exec(compile(code, 'modeling', 'exec'), ns)
cfg = WhisperConfig(d_model=512, encoder_layers=6, encoder_attention_heads=8, encoder_ffn_dim=2048, num_mel_bins=80, max_source_positions=1500); cfg._attn_implementation = 'eager'
m = ns['HifzStudent'](WhisperEncoder(cfg)); missing, unknown = m.load_state_dict(load_file(src), strict=False); m.eval()
assert not unknown and all('embed_positions' in k for k in missing), (missing, unknown)  # sonst wären Teile des Modells zufällig
LV = [l for l in ns['LEVELS'] if l != 'phonemes']
class W(torch.nn.Module):
    def __init__(s): super().__init__(); s.m = m
    def forward(s, mel, riwaya):
        o = s.m(mel, None, riwaya); return (o['phonemes'].log_softmax(-1), *[o[l].log_softmax(-1) for l in LV])
w = W().eval(); f = out + '.f32'
torch.onnx.export(w, (torch.randn(1, 80, 700), torch.tensor([0])), f, input_names=['mel', 'riwaya'], output_names=['logprobs', *LV], dynamic_axes={'mel': {2: 't'}, **{n: {1: 'f'} for n in ['logprobs', *LV]}}, opset_version=17, dynamo=False)
quantize_dynamic(f, out, op_types_to_quantize=['MatMul'], per_channel=True, weight_type=QuantType.QInt8, nodes_to_exclude=[n.name for n in onnx.load(f).graph.node if n.op_type == 'MatMul' and 'heads' in n.name])
import onnxruntime as ort
a, b = ort.InferenceSession(f), ort.InferenceSession(out)
for T in (300, 1100):
    x = {'mel': np.random.randn(1, 80, T).astype(np.float32), 'riwaya': np.array([0])}
    with torch.no_grad(): t = w(torch.tensor(x['mel']), torch.tensor([0]))[0].numpy()
    p, q = a.run(['logprobs'], x)[0], b.run(['logprobs'], x)[0]; print(T, p.shape, 'f32 max', np.abs(p - t).max(), 'int8 gleich', (q.argmax(-1) == t.argmax(-1)).mean())
os.remove(f); print(os.path.getsize(out))
