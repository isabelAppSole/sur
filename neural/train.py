"""Entrenamiento experimental desde cero. Requiere PyTorch 2.x.
Uso: python neural/train.py corpus.txt soledad.pt
El corpus debe ser UTF-8 y contar con derechos de uso.
"""
import sys
import torch
from torch import nn
import torch.nn.functional as F

class Soledad(nn.Module):
    def __init__(self):
        super().__init__()
        self.token = nn.Embedding(256, 1024)
        self.position = nn.Embedding(256, 1024)
        self.blocks = nn.TransformerEncoder(nn.TransformerEncoderLayer(1024, 16, 4096, dropout=0.1, batch_first=True, norm_first=True, activation="gelu"), 16)
        self.norm = nn.LayerNorm(1024)
        self.head = nn.Linear(1024, 256, bias=False)
        self.head.weight = self.token.weight

    def forward(self, x):
        n = x.size(1)
        h = self.token(x) + self.position(torch.arange(n, device=x.device))
        mask = torch.ones(n,n,device=x.device,dtype=torch.bool).triu(1)
        return self.head(self.norm(self.blocks(h, mask=mask)))

def train():
    torch.manual_seed(42)
    data = torch.tensor(list(open(sys.argv[1],"rb").read()), dtype=torch.long)
    train_data = data
    val_data = torch.tensor(list(open(sys.argv[1]+".val","rb").read()), dtype=torch.long)
    if min(len(train_data), len(val_data)) <= 256:
        raise ValueError("Corpus insuficiente")
    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = Soledad().to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=0.0003)
    def batch(source):
        starts = torch.randint(len(source)-256,(4,))
        a = torch.stack([source[i:i+257] for i in starts]).to(device)
        return a[:,:-1], a[:,1:]
    best = float("inf")
    for step in range(int(sys.argv[3]) if len(sys.argv)>3 else 10000):
        model.train()
        x,y = batch(train_data)
        loss = F.cross_entropy(model(x).reshape(-1,256),y.reshape(-1))
        opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(),1.0)
        opt.step()
        if step % 250 == 0:
            model.eval()
            with torch.no_grad():
                scores = []
                for _ in range(8):
                    x,y = batch(val_data)
                    scores.append(F.cross_entropy(model(x).reshape(-1,256),y.reshape(-1)).item())
            score = sum(scores)/len(scores)
            print(step, loss.item(), score, flush=True)
            if score < best:
                best = score
                torch.save({"weights":model.state_dict(),"validation_loss":best,"format":"soledad-byte-v3"},sys.argv[2])

if __name__ == "__main__":
    train()
