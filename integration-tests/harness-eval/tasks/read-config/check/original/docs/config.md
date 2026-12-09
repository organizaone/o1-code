# Configuration

Settings are merged in this order, later ones winning:

1. `config/defaults.json`
2. `config/<environment>.json`
3. `config/services/<service>.json`
4. `deploy/<environment>.env`, as `<SERVICE>_<KEY>=value`
