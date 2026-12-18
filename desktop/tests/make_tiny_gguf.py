import sys, numpy as np
sys.path.insert(0, '/home/claude/llama.cpp/gguf-py')
import gguf
out = sys.argv[1]
n_embd, n_layer, n_ff, n_head = 64, 2, 128, 4
rng = np.random.default_rng(7)
tokens, scores, types = [], [], []
def add(t, s=0.0, ty=1): tokens.append(t); scores.append(float(s)); types.append(int(ty))
add('<unk>', 0, 2); add('<s>', 0, 3); add('</s>', 0, 3); add('<|im_start|>', 0, 3); add('<|im_end|>', 0, 3)
for b in range(256): add('<0x%02X>' % b, 0, 6)
for i, w in enumerate('the a hello world ok yes no and of to in is it you that was for on are with as I his they be at one have this from or had by word but what some we can out other were all there when up use your how said an each she which do their time if will way about many then them write would like so these her long make thing see him two has look more day could go come did number sound most people my over know water than call first who may down side been now find'.split()):
    add('▁' + w, -float(i), 1)
w = gguf.GGUFWriter(out, 'llama')
w.add_name('vexy-tiny-test'); w.add_context_length(8192); w.add_embedding_length(n_embd); w.add_block_count(n_layer)
w.add_feed_forward_length(n_ff); w.add_head_count(n_head); w.add_head_count_kv(n_head); w.add_layer_norm_rms_eps(1e-5)
w.add_rope_dimension_count(n_embd // n_head); w.add_file_type(0)
w.add_tokenizer_model('llama'); w.add_token_list(tokens); w.add_token_scores(scores); w.add_token_types(types)
w.add_bos_token_id(1); w.add_eos_token_id(4); w.add_unk_token_id(0); w.add_add_bos_token(False)
w.add_chat_template("{% for m in messages %}<|im_start|>{{ m['role'] }}\n{{ m['content'] }}<|im_end|>\n{% endfor %}{% if add_generation_prompt %}<|im_start|>assistant\n{% endif %}")
V = len(tokens)
t = lambda *s: (rng.standard_normal(s) * 0.02).astype(np.float32)
w.add_tensor('token_embd.weight', t(V, n_embd)); w.add_tensor('output_norm.weight', np.ones(n_embd, np.float32)); w.add_tensor('output.weight', t(V, n_embd))
for i in range(n_layer):
    p = f'blk.{i}.'
    w.add_tensor(p+'attn_norm.weight', np.ones(n_embd, np.float32)); w.add_tensor(p+'ffn_norm.weight', np.ones(n_embd, np.float32))
    for n in ['attn_q', 'attn_k', 'attn_v', 'attn_output']: w.add_tensor(p+n+'.weight', t(n_embd, n_embd))
    w.add_tensor(p+'ffn_gate.weight', t(n_ff, n_embd)); w.add_tensor(p+'ffn_up.weight', t(n_ff, n_embd)); w.add_tensor(p+'ffn_down.weight', t(n_embd, n_ff))
w.write_header_to_file(); w.write_kv_data_to_file(); w.write_tensors_to_file(); w.close()
print('ok', V)
