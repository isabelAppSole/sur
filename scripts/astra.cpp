// Motor local para los grafos Pocket TTS ES de Astra Mini. ABI Linux x86-64.
#include "onnxruntime_cxx_api.h"
#include "sentencepiece_processor.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <fstream>
#include <iostream>
#include <random>
#include <stdexcept>
#include <sys/resource.h>
using namespace std;
using Tensor=Ort::Value;
using Batch=vector<Tensor>;
using Frame=array<float,32>;
static Ort::Env env(ORT_LOGGING_LEVEL_ERROR,"astra");
static Ort::AllocatorWithDefaultOptions alloc;
static auto cpu=Ort::MemoryInfo::CreateCpu(OrtArenaAllocator,OrtMemTypeDefault);

template<class T> Tensor tensor(T* data,size_t count,initializer_list<int64_t> shape){
    return Tensor::CreateTensor<T>(cpu,data,count,shape.begin(),shape.size());
}
struct Net {
    Ort::Session session{nullptr};
    vector<string> inputs,outputs;
    vector<const char*> in,out;
    explicit Net(const char* path){
        Ort::SessionOptions opt;
        opt.SetIntraOpNumThreads(1).SetInterOpNumThreads(1);
        opt.SetExecutionMode(ORT_SEQUENTIAL);
        opt.DisableCpuMemArena().DisableMemPattern();
        opt.AddConfigEntry("session.disable_prepacking","1");
        opt.SetGraphOptimizationLevel(GraphOptimizationLevel::ORT_ENABLE_BASIC);
        session=Ort::Session(env,path,opt);
        for(size_t i=0;i<session.GetInputCount();++i) inputs.emplace_back(session.GetInputNameAllocated(i,alloc).get());
        for(size_t i=0;i<session.GetOutputCount();++i) outputs.emplace_back(session.GetOutputNameAllocated(i,alloc).get());
        for(auto& name:inputs) in.push_back(name.c_str());
        for(auto& name:outputs) out.push_back(name.c_str());
    }
    Batch initial(size_t offset,bool personal=false){
        ifstream file;
        if(personal) file.open("state.dat",ios::binary);
        Batch state;
        for(size_t i=0;i<offset;++i) state.emplace_back(nullptr);
        for(size_t i=offset;i<in.size();i++){
            auto info=session.GetInputTypeInfo(i);
            auto d=info.GetTensorTypeAndShapeInfo();
            auto shape=d.GetShape();
            auto kind=d.GetElementType();
            auto v=Tensor::CreateTensor(alloc,shape.data(),shape.size(),kind);
            size_t width=kind==ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT16?2:kind==ONNX_TENSOR_ELEMENT_DATA_TYPE_INT64?8:
                         kind==ONNX_TENSOR_ELEMENT_DATA_TYPE_BOOL?1:4;
            size_t bytes=d.GetElementCount()*width;
            auto ptr=static_cast<char*>(v.GetTensorMutableRawData());
            memset(ptr,0,bytes);
            if(personal){
                // Se conservan los 135 pasos de referencia, sin el audio ni el codificador.
                size_t used=shape.size()==4 ? 135*1024*2 : 8;
                if(used>bytes || !file.read(ptr,used)) throw runtime_error("estado personal incompatible");
            }
            state.push_back(move(v));
        }
        return state;
    }
    Batch run(const Batch& args){
        if(args.size()!=in.size()) throw runtime_error("entradas");
        return session.Run(Ort::RunOptions{nullptr},in.data(),args.data(),args.size(),out.data(),out.size());
    }
};
using Pieces=vector<int64_t>;
vector<Pieces> splitText(string text){
    sentencepiece::SentencePieceProcessor sp;
    if(!sp.Load("tokenizer.model").ok()) throw runtime_error("tokenizador");
    vector<Pieces> parts;
    while(!text.empty()){
        size_t n=min(text.size(),size_t(156));
        while(true){
            if(n<text.size()){
                auto cut=text.find_last_of(".!?",n-1);
                if(cut==string::npos || cut<n/2) cut=text.find_last_of(" ,;",n-1);
                if(cut!=string::npos && cut>0) n=cut+1;
                while(n && (text[n]&0xc0)==0x80) --n;
            }
            if(!n) throw runtime_error("texto");
            auto phrase=text.substr(0,n);
            auto end=phrase.find_last_not_of(" \t\r\n");
            if(end==string::npos){ text.erase(0,n);break; }
            phrase.resize(end+1);
            if(string(".!?").find(phrase.back())==string::npos) phrase+='.';
            vector<int> ids;
            if(!sp.Encode(phrase,&ids).ok() || ids.empty()) throw runtime_error("tokenización");
            if(ids.size()>70){ n=n*2/3; continue; }
            parts.emplace_back(ids.begin(),ids.end());
            if(parts.size()>12) throw runtime_error("texto extenso");
            text.erase(0,n);
            text.erase(0,text.find_first_not_of(" \t\r\n"));
            break;
        }
    }
    return parts;
}

vector<vector<Frame>> generate(vector<Pieces>& parts){
    Net main("flow_lm_main.onnx"),flow("flow_lm_flow.onnx"),text("text_conditioner.onnx");
    mt19937 rng(42);
    normal_distribution<float> noise(0,sqrtf(0.6f));
    vector<vector<Frame>> result;
    size_t total=0;
    for(auto& ids:parts){
        auto& frames=result.emplace_back();
        auto state=main.initial(2,true);
        Batch arg;
        arg.push_back(tensor(ids.data(),ids.size(),{1,int64_t(ids.size())}));
        float dummy=0;
        state[0]=tensor(&dummy,0,{1,0,32});
        state[1]=move(text.run(arg).at(0));
        state=main.run(state);
        Frame seq; seq.fill(NAN);
        int stop=-1;
        for(int i=0;i<178;i++){
            state[0]=tensor(seq.data(),32,{1,1,32});
            state[1]=tensor(&dummy,0,{1,0,1024});
            state=main.run(state);
            if(stop<0 && state[1].GetTensorData<float>()[0]>0) stop=i+2;
            if(stop==i) break;
            if(++total>735) throw runtime_error("audio extenso");
            for(float& x:seq) x=noise(rng);
            for(int j=0;j<2;++j){
                float s=j*0.5f,t=s+0.5f;
                Batch args;
                args.push_back(tensor(state[0].GetTensorMutableData<float>(),1024,{1024}));
                args.push_back(tensor(&s,1,{1,1}));
                args.push_back(tensor(&t,1,{1,1}));
                args.push_back(tensor(seq.data(),32,{1,32}));
                auto dir=flow.run(args);
                for(int k=0;k<32;k++) seq[k]+=0.5f*dir[0].GetTensorData<float>()[k];
            }
            frames.push_back(seq);
        }
        if(stop<0 || stop>=178) throw runtime_error("frase extensa");
    }
    return result;
}

void decode(vector<vector<Frame>>& parts){
    // Liberar los modelos generadores antes de cargar el decodificador.
    Net dec("mimi_decoder.onnx");
    vector<int16_t> pcm;
    pcm.reserve(1500000);
    float peak=0;
    for(auto& frames:parts){
        auto state=dec.initial(1);
        for(auto& frame:frames){
            state[0]=tensor(frame.data(),32,{1,1,32});
            state=dec.run(state);
            auto src=state[0].GetTensorData<float>();
            const size_t count=state[0].GetTensorTypeAndShapeInfo().GetElementCount();
            for(size_t i=0;i<count;i++){
                if(!isfinite(src[i])) throw runtime_error("muestra inválida");
                peak=max(peak,abs(src[i]));
                pcm.push_back(int16_t(clamp(src[i],-1.f,1.f)*32767.f));
            }
        }
        pcm.insert(pcm.end(),2400,0);
    }
    if(peak<0.001f || pcm.size()>1499978) throw runtime_error("duración");
    auto write=[](uint32_t n,int bytes=4){cout.write(reinterpret_cast<const char*>(&n),bytes);};
    cout<<"RIFF"; write(36+2*pcm.size());cout<<"WAVEfmt ";write(16);write(1,2);write(1,2);
    write(24000);write(48000);write(2,2);write(16,2);cout<<"data";write(2*pcm.size());
    cout.write(reinterpret_cast<const char*>(pcm.data()),2*pcm.size());
}
int main(){
    try{
        string text((istreambuf_iterator<char>(cin)),{});
        if(text.empty() || text.size()>4096) return 2;
        auto parts=splitText(text);
        auto frames=generate(parts);
        decode(frames);
        rusage usage{}; getrusage(RUSAGE_SELF,&usage);
        cerr<<"peak_kib="<<usage.ru_maxrss<<endl;
        return 0;
    }catch(const exception& ex){cerr<<ex.what()<<endl;return 1;}
}
