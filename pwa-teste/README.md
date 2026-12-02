# Teste do app do celular

Roteiro de ponta a ponta do PWA contra um Supabase de mentira (`fakedb.py`), que lê o esquema das
migrations e recusa coluna inexistente, valor fora do check e campo obrigatório faltando.

    cd pwa && python3 -m http.server 8777 &
    python3 pwa-teste/teste_pwa.py

Precisa de `playwright` (Python) e do Chrome em `/usr/bin/google-chrome`. Os dados são inventados.
