#!/usr/bin/env python3
"""Preparación privada, fuera del servidor de Discord. Entrada de prepare-astra.py."""
import argparse
import os
import shutil
import wave
from pathlib import Path

os.environ["OMP_NUM_THREADS"] = os.environ["OPENBLAS_NUM_THREADS"] = "1"
import numpy as np
import onnx
from onnx import helper as h, numpy_helper as nh
import onnxruntime as rt
from onnxruntime.quantization import quantize_dynamic, QuantType


def convert(source, destination):
    if source.stem == 'text_conditioner':
        m = onnx.load(source)
        weights = nh.to_array(m.graph.initializer[0])
        assert weights.shape == (4001, 1024)
        scales = np.maximum(np.abs(weights).max(1, keepdims=True), 1e-10) / 127
        values = np.rint(weights / scales).clip(-127,127).astype('int8')
        del m.graph.initializer[:]
        del m.graph.node[:]
        m.graph.initializer.extend([nh.from_array(values,'table'),nh.from_array(scales,'scale')])
        m.graph.node.extend([
            h.make_node('Gather',['table','token_ids'],['q']),
            h.make_node('Gather',['scale','token_ids'],['s']),
            h.make_node('Cast',['q'],['f'],to=1),
            h.make_node('Mul',['f','s'],['embeddings'])])
    else:
        quantize_dynamic(source,str(destination),weight_type=QuantType.QInt8,
                         per_channel=True,op_types_to_quantize=['MatMul','Gemm'])
        m = onnx.load(destination)
    if source.stem == 'flow_lm_main':
        # 135 pasos de voz, 70 de texto y hasta 178 de audio.
        for v in list(m.graph.input)+list(m.graph.output)+list(m.graph.value_info):
            for dim in v.type.tensor_type.shape.dim:
                if dim.dim_value == 1000:
                    dim.dim_value = 384
    onnx.save_model(m,destination,save_as_external_data=True,all_tensors_to_one_file=True,
                    location=destination.stem+'.bin',size_threshold=65000)
    onnx.checker.check_model(str(destination))


def session(path):
    options=rt.SessionOptions()
    options.intra_op_num_threads=options.inter_op_num_threads=1
    options.enable_cpu_mem_arena=False
    if path.stem != 'mimi_encoder':
        options.enable_mem_pattern=False
        options.add_session_config_entry('session.disable_prepacking','1')
        options.graph_optimization_level=rt.GraphOptimizationLevel.ORT_ENABLE_BASIC
    return rt.InferenceSession(str(path),options,providers=['CPUExecutionProvider'])


def condition(src,dest):
    with wave.open(str(src/'voz/mi-voz.wav')) as f:
        assert (f.getframerate(),f.getsampwidth(),f.getnchannels()) == (24000,2,1)
        audio=np.frombuffer(f.readframes(f.getnframes()),'<i2').astype(np.float32)/32768
    reference=session(src/'models/mimi_encoder.onnx').run(None,{'audio':audio[None,None,:]})[0]
    if reference.shape!=(1,135,1024) or not np.isfinite(reference).all():
        raise ValueError('Se requiere la referencia personal del paquete original de Astra Mini.')
    alt=session(dest/'mimi_encoder.onnx').run(None,{'audio':audio[None,None,:]})[0]
    print('Coseno de los tensores de referencia',np.vdot(reference,alt)/np.linalg.norm(reference)/np.linalg.norm(alt))
    net=session(dest/'flow_lm_main.onnx')
    inputs={'text_embeddings':reference,'sequence':np.empty((1,0,32),np.float32)}
    for d in net.get_inputs()[2:]:
        inputs[d.name]=np.zeros(d.shape,np.float16 if len(d.shape)==4 else np.int64)
    values=net.run(None,inputs)[2:]
    assert len(values)==18
    with (dest/'state.dat').open('xb') as f:
        for a in values:
            if a.ndim==4:
                a=a[:,:135]
            else:
                assert a.item()==135
            f.write(a.tobytes())
    assert (dest/'state.dat').stat().st_size==3317808


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('destination',type=Path)
    args=parser.parse_args()
    src,dst=args.source.resolve(),args.destination.resolve()
    os.umask(0o077)
    dst.mkdir(parents=True,exist_ok=False)
    try:
        for name in ('text_conditioner','flow_lm_flow','mimi_decoder','mimi_encoder','flow_lm_main'):
            convert(src/'models'/(name+'.onnx'),dst/(name+'.onnx'))
        shutil.copyfile(src/'models/tokenizer.model',dst/'tokenizer.model')
        for name in ['MODEL_LICENSE.txt','VOICE_ATTRIBUTION.md']:
            shutil.copyfile(src/name,dst/name)
        condition(src,dst)
        for file in dst.glob('*.onnx'):
            session(file)
    except BaseException:
        shutil.rmtree(dst)
        raise
