# Plano: mover o armário no 3D (cenário "Armário")

Desenho aprovado: `docs/superpowers/specs/2026-12-03-armario-mover-3d-design.md`.

## Ideia central

O armário continua montado no referencial de hoje (costas em z = -P, centrado em x = 0), que é o "referencial local". A posição vira uma transformação só (giro de 0, +90 ou -90 graus em y mais translação) aplicada a um grupo único do Three com móvel, prateleiras, cabideiro, trilhos e folhas. Estado: `{ parede, pos, h }` (pos = centro ao longo da parede: x no fundo, z nas laterais; h = quanto subiu da altura original). Nada é gravado.

## Tarefas

1. `apresentacao_armario.js` (novo, puro, UMD `ApresentacaoArmario`) + `test/apresentacao_armario.test.js` (primeiro os testes).
   - `ORIGEM`, `limites(sala, parede)`, `ajustar(sala, estado)` (cantos, chão, teto, assento a 80 mm), `noLugar(estado)`
   - `transformacao(sala, estado) -> { angulo, x, y, z }`, `paraMundo(t, p)`, `paraLocal(t, p)`, `direcao(t, v)`
   - `alvoDoRaio(sala, origem, direcao, k) -> { parede, ao, y } | null` (parede de dentro; passando do canto, segue na parede do lado, mesmo que ela esteja escondida)
   - `pegar(sala, estado, origem, direcao, ponto)`, `arrastar(sala, pegada, origem, direcao) -> estado | null`
   - `folgaDaDobradica(sala, estado, lado, x)`, `anguloGiro(folga, largura, saliencia)`
   - `posicaoPessoa(sala, estado) -> { x, z }`
   - `azimute(parede, az)`, `veDeFrente(parede, az)`, `paredesEscondidas(sala, x)`, `foco(sala, estado, centro)`, `apoio(sala, estado)`, `noAcerto(acertos)`
2. `apresentacao_cena.js`: só no cenário `armario` do sistema, paredes laterais, piso até o fim delas, peças marcadas `doArmario`, pessoa reposicionada, limite do giro junto ao canto, `cena.armario = { sala, estado, t }`. `escolhas.armario` é a entrada.
3. `apresentacao_cotas.js`: cotas passam pela transformação.
4. `apresentacao3d.js`: grupo do armário, contorno, Ctrl + clique, arrastar, "Mover armário" e "Voltar ao lugar", vistas, parede lateral escondida vista de fora, arrasto da porta no referencial local, texto de dica.
5. `apresentacao_realismo.js`: sombra de contato do armário apoiado no chão (`apoio`).
6. Páginas (`orcamentos.html`, `ambientes.html`): novo script antes de `apresentacao_cena.js`, `?v=` nos alterados, teste de versão.
7. Verificação no Edge headless (três paredes, canto, suspenso, porta aberta e correr na lateral, arrasto real), `npm test`, docs.

## Casos de risco

- Vista em perspectiva fica do lado de fora da parede lateral: ela some, e o arrasto até ela é feito "passando do canto".
- Soltar numa parede em que a câmera veria as costas: a vista é reposta de frente.
- Porta de giro junto ao canto: abre menos que 100 graus para não entrar na parede.
- Correr que sai do vão: o curso da folha conta na largura que o armário ocupa nos cantos.
- Cancelamento do arraste (pinça, pointercancel): volta ao lugar de antes.
- Outros cenários não podem mudar em nada.
