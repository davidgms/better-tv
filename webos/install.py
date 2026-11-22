#!/usr/bin/env python3
"""Installs Better TV on an LG TV in Developer Mode, over your Wi-Fi.

    python3 webos/install.py 192.168.1.50              # install or update, then open it
    python3 webos/install.py 192.168.1.50 --uninstall  # remove it
    python3 webos/install.py 192.168.1.50 --helper     # the Home helper instead (webos/home-helper); --uninstall too
    python3 webos/install.py 192.168.1.50 --backup     # only the backup below: before updating the Developer Mode app

Before the first install, on the TV: install "Developer Mode" from the LG Content Store, sign in with a free LG
developer account (webostv.developer.lge.com), turn on Dev Mode Status (the TV restarts), then turn on Key Server.
The app shows the TV's IP address and a passphrase.

The first time, this downloads the TV's key from its Key Server and asks for that passphrase (type it here; it is
not stored). The unlocked key is kept in ~/.ssh/bettertv_webos_<IP>, so updates need neither. The app is copied over
SSH (port 9922) and installed with the TV's own installer (com.webos.appInstallService), the way LG's tools do it.
On a TV that isn't 4K (Full HD or HD), it goes in at 1280 x 720, the size those TVs draw apps at (--1080p: as built).
Each run first copies the photos sent from a phone and the home screen's settings from the TV to backup.local/:
when Developer Mode turns off the TV wipes them with the apps, and --helper puts them back.
Install flow based on FreeMyTvWebOS by danielthejoker18 (MIT). Needs Python 3 and OpenSSH (ssh, ssh-keygen).
"""
import getpass
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'webos'))
import build  # noqa: E402  (reads and changes the package's appinfo.json)

# --helper installs the Home helper (webos/home-helper) instead of Better TV.
HELPER = '--helper' in sys.argv
IPK = os.path.join(ROOT, 'HomeHelper-webos.ipk' if HELPER else 'BetterTV-webos.ipk')
with open(os.path.join(ROOT, 'webos', 'home-helper' if HELPER else '', 'appinfo.json'), encoding='utf-8') as f:
    APP_ID = json.load(f)['id']
TEMP = '/media/developer/temp/bettertv.ipk'
KEPT = '/media/developer/temp'   # the helper's photos and the settings copy (webos/home-helper)
BACKUP = os.path.join(ROOT, 'backup.local')
KEPT_FILES = ('btv-settings.json', 'btv-reminders.json')
SSH_OPTS = ['-o', 'StrictHostKeyChecking=no', '-o', 'UserKnownHostsFile=' + os.devnull, '-o', 'LogLevel=ERROR',
            '-o', 'HostKeyAlgorithms=+ssh-rsa', '-o', 'PubkeyAcceptedKeyTypes=+ssh-rsa', '-p', '9922']


def key_path(ip):
    return os.path.join(os.path.expanduser('~'), '.ssh', 'bettertv_webos_' + ip.replace('.', '_'))


def lock(path):
    """Only this user may read the key: chmod is enough on macOS and Linux, Windows' OpenSSH checks the file's ACL."""
    os.chmod(path, 0o600)
    if os.name != 'nt':
        return
    # By SID, not name: a domain PC that lost its trust with the domain can't resolve names. As bytes: whoami writes in
    # the console's code page, which a user name with accents may not decode from.
    out = subprocess.run(['whoami', '/user', '/fo', 'csv', '/nh'], capture_output=True).stdout
    sid = re.search(rb'S-1-[0-9-]+', out)
    if sid:
        subprocess.run(['icacls', path, '/inheritance:r', '/grant:r', '*%s:F' % sid.group().decode()], capture_output=True)


def fetch_key(ip):
    """The TV's SSH key from its Key Server, unlocked with the passphrase the TV shows."""
    path = key_path(ip)
    if os.path.exists(path):
        return path
    url = 'http://%s:9991/webos_rsa' % ip
    print('Getting the TV\'s key from %s ...' % url)
    try:
        with urllib.request.urlopen(url, timeout=6) as r:
            data = r.read()
    except Exception as e:
        sys.exit('Couldn\'t reach the Key Server (%s). In the TV\'s Developer Mode app, turn on Key Server.' % e)
    passphrase = getpass.getpass('Passphrase shown in Developer Mode on the TV: ').strip()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = tempfile.NamedTemporaryFile(delete=False)
    tmp.write(data)
    tmp.close()
    lock(tmp.name)
    unlock = subprocess.run(['ssh-keygen', '-p', '-P', passphrase, '-N', '', '-f', tmp.name], capture_output=True, text=True)
    if unlock.returncode != 0:
        os.unlink(tmp.name)
        # ssh-keygen's last line says why: a wrong passphrase, or a key file others can read ("bad permissions").
        reason = (unlock.stderr.strip().splitlines() or [''])[-1]
        sys.exit('That passphrase didn\'t unlock the key (%s). Check it on the TV (Developer Mode) and try again.' % reason)
    shutil.move(tmp.name, path)
    lock(path)
    return path


def ssh(ip, key, command, data=None, tty=False):
    args = ['ssh'] + (['-tt'] if tty else []) + SSH_OPTS + ['-i', key, 'prisoner@' + ip, command]
    return subprocess.run(args, input=data, capture_output=True, text=data is None)


def luna(ip, key, uri, payload, replies=1, wait=20):
    # luna-send-pub prints nothing without a terminal (-tt), and the installer streams several replies.
    # Older webOS ships BusyBox before 1.30, whose timeout only takes -t SECS.
    # Some (webOS 6) refuse the terminal; there -i streams the replies without one, until the timeout.
    timeout = "if timeout -t 1 true 2>/dev/null; then T='timeout -t %d'; else T='timeout %d'; fi; " % (wait, wait)
    message = "%s '%s'" % (uri, json.dumps(payload, separators=(',', ':')))
    out = ssh(ip, key, timeout + '$T luna-send-pub -n %d %s' % (replies, message), tty=True).stdout or ''
    if not out.strip():
        out = ssh(ip, key, timeout + '$T luna-send-pub -i %s </dev/null' % message).stdout or ''
    return out


def backup(ip, key):
    """The TV's photos and settings copy into backup.local/. Photos already there aren't copied again (each is written
    once); a wiped TV (no photo folder) leaves the backup as it is."""
    listing = ssh(ip, key, 'cd %s/btv-photos && ls' % KEPT)
    if listing.returncode != 0:   # no folder: a TV wiped by Developer Mode, or no helper yet
        print('No photos on the TV to back up; backup.local/ stays as it is.')
        return
    names = [n for n in listing.stdout.split() if not n.endswith('.part')]
    local = os.path.join(BACKUP, 'btv-photos')
    os.makedirs(local, exist_ok=True)
    have = set(os.listdir(local))
    want = [n for n in names if n not in have or n == 'order.json']   # the order changes; the rest is written once
    if want:
        out = ssh(ip, key, 'cd %s/btv-photos && tar cf - %s' % (KEPT, ' '.join("'%s'" % n for n in want if "'" not in n)), data=b'')
        with tarfile.open(fileobj=io.BytesIO(out.stdout)) as tar:
            for m in tar.getmembers():   # plain files of this folder only
                if m.isfile() and '/' not in m.name and m.name in want:
                    with open(os.path.join(local, m.name), 'wb') as f:
                        f.write(tar.extractfile(m).read())
    for n in have - set(names):
        os.remove(os.path.join(local, n))   # deleted on the phone
    for name in KEPT_FILES:
        out = ssh(ip, key, 'cat %s/%s 2>/dev/null' % (KEPT, name), data=b'')
        if out.returncode == 0 and out.stdout:
            with open(os.path.join(BACKUP, name), 'wb') as f:
                f.write(out.stdout)
    print('Backup of the TV\'s photos and settings: %d photos in backup.local/.' % len([n for n in names if is_photo(n)]))


def is_photo(name):
    return re.match(r'^[a-z0-9-]{1,64}\.(jpg|jpeg|png|webp)$', name) is not None


def restore(ip, key):
    """backup.local/ back on a TV that has lost it (Developer Mode turned off), before the helper starts."""
    local = os.path.join(BACKUP, 'btv-photos')
    files = sorted(os.listdir(local)) if os.path.isdir(local) else []
    if files and ssh(ip, key, '[ -d %s/btv-photos ]' % KEPT).returncode != 0:
        buf = io.BytesIO()
        with tarfile.open(fileobj=buf, mode='w') as tar:
            for n in files:
                tar.add(os.path.join(local, n), arcname=n)
        # Open to the helper, which runs as its own user.
        ssh(ip, key, 'mkdir -p {0}/btv-photos && cd {0}/btv-photos && tar xf - && chmod 777 . && chmod 666 *'.format(KEPT),
            data=buf.getvalue())
        print('Put back %d photos from backup.local/.' % len([n for n in files if is_photo(n)]))
    for name in KEPT_FILES:
        path = os.path.join(BACKUP, name)
        if os.path.isfile(path):
            with open(path, 'rb') as f:
                ssh(ip, key, '[ -e {0}/{1} ] || {{ cat > {0}/{1} && chmod 666 {0}/{1}; }}'.format(KEPT, name), data=f.read())


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args or not re.match(r'^\d{1,3}(\.\d{1,3}){3}$', args[0]):
        sys.exit(__doc__)
    ip = args[0]
    if not shutil.which('ssh') or not shutil.which('ssh-keygen'):
        sys.exit('OpenSSH (ssh and ssh-keygen) is needed.')
    key = fetch_key(ip)
    try:
        backup(ip, key)
    except Exception as e:   # a backup that fails never stops an install
        if '--backup' in sys.argv:
            sys.exit('The backup failed: %s' % e)
        print('No backup this time (%s).' % e)
    if '--backup' in sys.argv:
        return

    if '--uninstall' in sys.argv:
        out = luna(ip, key, 'luna://com.webos.appInstallService/dev/remove', {'id': APP_ID}, replies=3, wait=30)
        print('Removed.' if '"returnValue":true' in out else 'The TV said: ' + out.strip())
        return

    # Always built fresh: an old package left in the folder (tools/check.sh puts the one before it back) would
    # install old code without a word.
    subprocess.run([sys.executable, os.path.join(ROOT, 'webos', 'home-helper' if HELPER else '', 'build.py')], check=True)
    with open(IPK, 'rb') as f:
        package = f.read()
    # Full HD and HD LGs draw apps at 1280 x 720, and some show one that asks for 1920 x 1080 only in the top left (#402).
    if not HELPER and '--1080p' not in sys.argv and build.resolution(package) != '1280x720':
        info = luna(ip, key, 'luna://com.webos.service.tv.systemproperty/getSystemInfo', {'keys': ['UHD']}, wait=5)
        if re.search(r'"UHD"\s*:\s*"?false', info):
            package = build.with_resolution(package, '1280x720')
            print('This TV isn\'t 4K, so the app goes in at 1280 x 720, the size it draws apps at.')
    print('Copying the app to the TV ...')
    copy = ssh(ip, key, 'mkdir -p /media/developer/temp && cat > ' + TEMP, data=package)
    if copy.returncode != 0:
        err = copy.stderr.decode('utf-8', 'replace') if isinstance(copy.stderr, bytes) else copy.stderr
        sys.exit('Couldn\'t copy it: %s\nIs Developer Mode still on? If the key changed, delete %s and try again.' % (err.strip(), key))
    print('Installing ...')
    out = luna(ip, key, 'luna://com.webos.appInstallService/dev/install', {'id': APP_ID, 'ipkUrl': TEMP, 'subscribe': True},
               replies=30, wait=60)
    if '"state":"installed"' not in out:
        sys.exit('The TV didn\'t finish installing. It said:\n' + out.strip())
    ssh(ip, key, 'rm -f ' + TEMP)
    if HELPER:
        restore(ip, key)
    luna(ip, key, 'luna://com.webos.applicationManager/launch', {'id': APP_ID})
    if HELPER:
        # A kept (persist) activity starts the helper again after the TV restarts, about a minute after it's on.
        # It fires once per start (applicationManager never completes it), which is all it needs.
        boot = {'activity': {'name': APP_ID + '.boot', 'description': 'Starts the Home helper when the TV starts',
                             'type': {'foreground': True, 'persist': True},
                             'schedule': {'interval': '10s', 'precise': True},
                             'callback': {'method': 'luna://com.webos.applicationManager/launch', 'params': {'id': APP_ID}}},
                'start': True, 'replace': True}
        out = luna(ip, key, 'luna://com.palm.activitymanager/create', boot, wait=5)
        if '"returnValue":true' not in out:
            print('The TV didn\'t set the helper to start by itself (open Better TV after a restart). It said: ' + out.strip())
        print('Installed and started: Home now opens Better TV (press Home twice quickly to stay on LG Home).')
        return
    print('Installed and open on the TV.')
    print('Tip: while Better TV is open, hold a number key on the remote to open it with that key from anywhere.')
    print('Developer Mode lasts about 40 days: the Home helper presses EXTEND every day; without it, open the Developer Mode')
    print('app now and then and press EXTEND.')
    print('Warning: if Developer Mode turns off (an update of the Developer Mode app can do it), the TV removes Better TV,')
    print('the helper, the phone\'s photos and the settings. Before updating that app, back up: python3 webos/install.py %s --backup' % ip)


if __name__ == '__main__':
    main()
