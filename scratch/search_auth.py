import os

# Search for AuthProvider
for root, dirs, files in os.walk(r'C:\Users\Lenovo\OneDrive\Desktop\MLOP\khataai\client\src'):
    for f in files:
        if f.endswith('.jsx') or f.endswith('.js'):
            path = os.path.join(root, f)
            try:
                with open(path, 'r', encoding='utf-8') as fh:
                    content = fh.read()
                    if 'AuthProvider' in content or 'auth-context' in content:
                        print(f'FOUND in {path}:')
                        for i, line in enumerate(content.split('\n'), 1):
                            if 'AuthProvider' in line or 'auth-context' in line:
                                print(f'  {i}: {line.strip()}')
            except:
                pass

print('\n--- Searching for ProtectedRoute ---')
for root, dirs, files in os.walk(r'C:\Users\Lenovo\OneDrive\Desktop\MLOP\khataai\client\src'):
    for f in files:
        if f.endswith('.jsx') or f.endswith('.js'):
            path = os.path.join(root, f)
            try:
                with open(path, 'r', encoding='utf-8') as fh:
                    content = fh.read()
                    if 'ProtectedRoute' in content:
                        print(f'FOUND in {path}')
            except:
                pass

print('\n--- Searching for localStorage token usage ---')
for root, dirs, files in os.walk(r'C:\Users\Lenovo\OneDrive\Desktop\MLOP\khataai\client\src\context'):
    for f in files:
        path = os.path.join(root, f)
        try:
            with open(path, 'r', encoding='utf-8') as fh:
                content = fh.read()
                print(f'FILE: {path}')
                print(content[:2000])
                print('---')
        except:
            pass
