#!/usr/bin/env python3
"""Builds the Home helper app: HomeHelper-webos.ipk (a native app that starts webos/home-helper/home-helper.js).

    python3 webos/home-helper/build.py
    python3 webos/install.py <IP> --ipk HomeHelper-webos.ipk    (or install it like any .ipk)
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'webos'))
from build import ar, tar_gz  # noqa: E402

IPK = os.path.join(ROOT, 'HomeHelper-webos.ipk')


def read(path):
    with open(path, 'rb') as f:
        return f.read()


def main():
    info = json.loads(read(os.path.join(HERE, 'appinfo.json')))
    app_id, version = info['id'], info['version']
    base = 'usr/palm/applications/' + app_id
    files = [('appinfo.json', read(os.path.join(HERE, 'appinfo.json')), 0o644),
             ('home-helper.js', read(os.path.join(HERE, 'home-helper.js')), 0o644),
             ('photos.js', read(os.path.join(HERE, 'photos.js')), 0o644),
             ('reminders.js', read(os.path.join(HERE, 'reminders.js')), 0o644),
             ('wiki.js', read(os.path.join(HERE, 'wiki.js')), 0o644),
             ('upload.html', read(os.path.join(HERE, 'upload.html')), 0o644),
             ('sora.ttf', read(os.path.join(ROOT, 'assets', 'fonts', 'SoraVariable.ttf')), 0o644),
             ('icon.png', read(os.path.join(ROOT, 'webos', 'icon.png')), 0o644),
             ('start', read(os.path.join(HERE, 'start')), 0o755)]
    package = json.dumps({'id': app_id, 'version': version, 'app': app_id}, indent=2).encode('utf-8')
    entries = [('usr', None), ('usr/palm', None), ('usr/palm/applications', None), (base, None)]
    entries += [(base + '/' + name, data, mode) for name, data, mode in files]
    entries += [('usr/palm/packages', None), ('usr/palm/packages/' + app_id, None),
                ('usr/palm/packages/' + app_id + '/packageinfo.json', package)]
    size = sum(len(f[1]) for f in files) + len(package)
    control = ('Package: %s\nVersion: %s\nSection: misc\nPriority: optional\nArchitecture: arm\nInstalled-Size: %d\n'
               'Maintainer: Better TV <https://github.com/davidgms/better-tv>\nDescription: Opens Better TV with the Home key.\n'
               'webOS-Package-Format-Version: 2\nwebOS-Packager-Version: 1.0.0\n' % (app_id, version, size))
    data = ar([('debian-binary', b'2.0\n'), ('control.tar.gz', tar_gz([('control', control.encode('utf-8'))])),
               ('data.tar.gz', tar_gz(entries))])
    with open(IPK, 'wb') as f:
        f.write(data)
    print('Built %s (%s %s)' % (os.path.basename(IPK), app_id, version))


if __name__ == '__main__':
    main()
