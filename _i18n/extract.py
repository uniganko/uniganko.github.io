import htmlseg,json,os
ROOT=os.path.dirname(os.path.abspath(__file__))+'/..'
PAGES=['index.html','about/index.html','credits/index.html','press-kit/index.html','support/index.html','privacy-policy/index.html','terms-and-conditions/index.html']
if __name__=='__main__':
    seen={}
    for p in PAGES:
        for a,b,t in htmlseg.segments(open(f'{ROOT}/{p}').read()): seen.setdefault(t,p)
    json.dump(seen,open(f'{ROOT}/_i18n/source.json','w'),ensure_ascii=False,indent=0)
    print(len(seen))
