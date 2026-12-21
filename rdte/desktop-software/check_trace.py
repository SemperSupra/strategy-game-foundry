"""Cross-check both public engines against the independently reviewed 32-row trace."""
from pathlib import Path
import hashlib
import json
import sys

# SGF run 50734925954, Windows client capture and JavaScript renderer comparison.
REFERENCE = "de3a0c117d942207c267c65829185cae65c39e30570d311ece195428c32081f2"


def check(directory):
    events = []
    receipts = json.loads((directory / 'gui-receipts.json').read_text())
    assert len(receipts) == 4
    for engine in ('emblem', 'motif'):
        folder = directory / engine
        for phase in ('first', 'reopen'):
            rows = [json.loads(row) for row in (folder / (phase + '.jsonl')).read_text().splitlines()]
            events.extend(rows)
            if phase == 'first':
                saved = rows[-1]
            else:
                assert rows[0]['save'] == saved['save']
                assert rows[0]['observation'] == saved['observation']
                assert json.loads((folder / 'session.json').read_text()) == rows[-1]['save']
            receipt, = (r for r in receipts if (r['engine'], r['phase']) == (engine, phase))
            capture, = (r for r in rows if r['event'] == 'capture')
            assert receipt['cropExact'] and receipt['hash'] == capture['observation']['selectedHash']
    assert len(events) == 32 and events == json.loads((directory / 'all-observations.json').read_text())
    canonical = json.dumps(events, sort_keys=True, separators=(',', ':')).encode()
    digest = hashlib.sha256(canonical).hexdigest()
    if digest != REFERENCE:
        raise ValueError(f'command, observation or save drift at trace {digest}')
    return {'traceSha256': digest, 'rows': len(events), 'captures': len(receipts)}


if __name__ == '__main__':
    print(json.dumps(check(Path(sys.argv[1]))))
