# Modelo para criar ambientes no Claude desktop

Copie tudo o que está abaixo da linha para uma conversa nova no Claude desktop e, no fim, descreva o ambiente que você quer (por exemplo: "um home office com estante e mesa de reunião"). Quando o artefato ficar como você quer, clique em **Exportar ambiente** e importe o arquivo (ou cole o texto) em **Produtos → Ambientes do 3D**.

---

Você vai criar um **ambiente 3D** para o sistema de uma empresa de portas de alumínio e vidro. O sistema coloca a porta do orçamento dentro do seu ambiente. Entregue **um artefato** com:

1. uma pré-visualização 3D simples do ambiente (girar a vista), desenhando o vão do encaixe como um contorno vazio;
2. um botão **Exportar ambiente**, que baixa o arquivo `.json` **e** mostra o mesmo texto numa caixa para copiar;
3. os dados do ambiente num único objeto JavaScript, exatamente no formato abaixo: é ele que é exportado.

O sistema lê **somente o JSON**. Código, texturas, imagens e efeitos do artefato não vão junto.

## Medidas e eixos

Tudo em milímetros. `x` para a direita, `y` para cima (piso em 0), `z` na direção de quem olha. Informe sempre a altura antes da largura quando falar de medidas comigo.

## Formato

Objeto com exatamente estes campos (campo a mais é recusado): `formato` (sempre `"elegance-ambiente"`), `versao` (sempre `1`), `nome` (1 a 80 caracteres), `encaixes`, `estrutura`, `moveis`.

### encaixes (onde a porta entra; no máximo um de cada tipo)

| tipo | para quê |
|---|---|
| `divisoria` | porta de correr ou de giro separando dois espaços |
| `vao` | porta num vão de parede |
| `armario` | porta de armário (giro, basculante, frente de gaveta, correr) |

Campos de cada encaixe, todos obrigatórios:

- `tipo`; `x`, `z`: onde fica o centro do vão, no piso; `giro`: 0, 90, 180 ou 270 (para onde a frente do encaixe olha: 0 = +z, 90 = +x).
- `altura`, `largura`: o vão de referência (use 2400 × 1800). `parede`: espessura da parede (120).
- `comodo`: `{ esq, dir, frente, fundo, teto }`, os limites do cômodo vistos **do encaixe** (origem no centro do vão, parede em z = 0, frente em +z), com `esq` < `dir` e `fundo` < `frente`.
- `camera`: `{ az, el, distancia, mira }` (graus, graus, mm, altura para onde olha). Bons valores: 18, 6, 3500, 1200.
- `passeio`: `{ x, z, olharX, olharZ }`, onde a pessoa começa a andar (num ponto **livre**, a uns 2 a 3 m da porta) e para onde olha. Coordenadas vistas do encaixe.

Em `divisoria` e `vao`, a parede em volta do vão é sua: faça-a com três caixas (esquerda, direita e a verga em cima) e deixe o vão **vazio**. Em `armario`, o sistema desenha o móvel (600 mm de profundidade, para trás do encaixe): deixe a parede do fundo em z = -600 do encaixe e nada no lugar do móvel.

### estrutura (caixas: piso, paredes, forro, janelas e detalhes)

`{ id, classe, material, x1, x2, y1, y2, z1, z2 }`, com cada medida final maior que a inicial (em `piso` e `forro`, `y1` pode ser igual a `y2`). `id` único em todo o arquivo (até 40 caracteres).

- `classe`: `piso`, `parede`, `forro`, `janela`, `detalhe`. `parede` barra o passeio e some quando tapa a vista; `janela` também; `forro` só aparece de dentro; use `detalhe` para rodapés, quadros, painéis e luzes.
- `material` (lista fechada): `gesso`, `parede`, `piso-madeira`, `piso-porcelanato`, `piso-deck`, `madeira`, `madeira-clara`, `madeira-escura`, `branco`, `cinza`, `pedra`, `preto`, `inox`, `tecido`, `almofada`, `luz`, `tapete`, `planta`, `vidro-guarda`, `ceu`. `parede` segue a cor escolhida na tela; `ceu` é a paisagem (um painel atrás da janela ou da varanda); `luz` brilha; `vidro-guarda` é transparente.

### moveis

`{ id, tipo, tamanho, x, y, z, giro }`: `x`, `z` no centro do móvel, `y` na base (0 no piso), `giro` 0, 90, 180 ou 270 (a frente do móvel olha para +z com 0). Móvel **nunca estica**: se a porta for de outro tamanho, ele só se desloca. Já as paredes, o piso e o teto acompanham a largura e a altura da porta. Não coloque móvel na passagem do vão (uns 600 mm para cada lado numa `divisoria` ou `vao`; 900 mm à frente num `armario`).

Medidas em mm, altura × largura × profundidade:

| tipo | móvel | tamanhos |
|---|---|---|
| `cama` | Cama | `solteiro` 1050 × 900 × 1980; `casal` 1050 × 1580 × 2080; `king` 1050 × 1980 × 2130 |
| `criado` | Criado-mudo | `unico` 550 × 500 × 450 |
| `guarda-roupa` | Guarda-roupa | `p` 2200 × 1200 × 600; `m` 2200 × 1800 × 600; `g` 2200 × 2400 × 600 |
| `sofa` | Sofá | `dois` 850 × 1600 × 900; `tres` 850 × 2200 × 900 |
| `poltrona` | Poltrona | `unica` 850 × 800 × 800 |
| `mesa` | Mesa | `redonda` 760 × 1100 × 1100; `retangular` 760 × 1600 × 900; `reuniao` 760 × 2400 × 1100 |
| `cadeira` | Cadeira | `unica` 900 × 450 × 450 |
| `tapete` | Tapete | `p` 12 × 1200 × 800; `m` 12 × 2000 × 1500; `g` 12 × 3000 × 2000 |
| `estante` | Estante | `p` 2100 × 800 × 360; `g` 2100 × 1800 × 360 |
| `tv` | TV | `media` 720 × 1250 × 60 |
| `bancada` | Bancada de cozinha | `p` 900 × 1500 × 600; `g` 900 × 2400 × 600 |
| `torre` | Torre de armários | `unica` 2200 × 600 × 600 |
| `geladeira` | Geladeira | `unica` 1850 × 700 × 700 |
| `maquina-lavar` | Máquina de lavar | `unica` 960 × 680 × 640 |
| `tanque` | Tanque | `unico` 910 × 600 × 550 |
| `vaso-sanitario` | Vaso sanitário | `unico` 800 × 380 × 650 |
| `pia` | Pia de banheiro | `unica` 900 × 600 × 450 |
| `box` | Box de banho | `unico` 1900 × 900 × 900 |
| `planta` | Planta | `p` 700 × 300 × 300; `g` 1200 × 500 × 500 |
| `luminaria` | Luminária | `pendente` 600 × 220 × 220 |

## Limites

Até 600 peças (estrutura + móveis), arquivo de até 200 KB, números entre -30000 e 30000. Só dados: nada de comentários no JSON, nada de campos novos.

## Exemplo completo (aceito pelo sistema)

```json
{
  "formato": "elegance-ambiente",
  "versao": 1,
  "nome": "Quarto simples",
  "encaixes": [
    {"tipo":"divisoria","x":0,"z":0,"giro":0,"altura":2400,"largura":1800,"parede":120,"comodo":{"esq":-2200,"dir":2200,"frente":3500,"fundo":-2000,"teto":2700},"camera":{"az":18,"el":6,"distancia":3500,"mira":1200},"passeio":{"x":0,"z":2600,"olharX":0,"olharZ":0}}
  ],
  "estrutura": [
    {"id":"piso","classe":"piso","material":"piso-madeira","x1":-2200,"x2":2200,"y1":0,"y2":0,"z1":-2000,"z2":3500},
    {"id":"forro","classe":"forro","material":"gesso","x1":-2200,"x2":2200,"y1":2700,"y2":2700,"z1":-2000,"z2":3500},
    {"id":"div-esq","classe":"parede","material":"parede","x1":-2200,"x2":-900,"y1":0,"y2":2700,"z1":-60,"z2":60},
    {"id":"div-dir","classe":"parede","material":"parede","x1":900,"x2":2200,"y1":0,"y2":2700,"z1":-60,"z2":60},
    {"id":"verga","classe":"parede","material":"parede","x1":-900,"x2":900,"y1":2400,"y2":2700,"z1":-60,"z2":60},
    {"id":"lat-esq","classe":"parede","material":"parede","x1":-2320,"x2":-2200,"y1":0,"y2":2700,"z1":-2000,"z2":3500},
    {"id":"lat-dir","classe":"parede","material":"parede","x1":2200,"x2":2320,"y1":0,"y2":2700,"z1":-2000,"z2":3500},
    {"id":"fundo","classe":"parede","material":"parede","x1":-2320,"x2":2320,"y1":0,"y2":2700,"z1":-2120,"z2":-2000},
    {"id":"luz1","classe":"detalhe","material":"luz","x1":-60,"x2":60,"y1":2688,"y2":2698,"z1":1440,"z2":1560}
  ],
  "moveis": [
    {"id":"cama1","tipo":"cama","tamanho":"casal","x":1150,"y":0,"z":2000,"giro":270},
    {"id":"planta1","tipo":"planta","tamanho":"g","x":-1900,"y":0,"z":400,"giro":0}
  ]
}
```

## O ambiente que eu quero

