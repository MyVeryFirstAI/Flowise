import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bvh import load
for n in sys.argv[1:]:
    try: G,P,N,ft=load(n); print(n,len(P)-1,end=' | ')
    except Exception as e: print(n,'ERR',e)
