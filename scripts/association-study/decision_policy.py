"""An order-invariant stopping rule using one unsigned score byte per card.

Only public words, scores and a number enter the decision. Calibration uses
planned lengths, before any card is revealed. All replay outcomes are outside
this module.
"""
import numpy as np


def encode(raw):
    assert np.isfinite(raw).all()
    return np.clip(np.floor(raw*16+.5)+80,0,255).astype(np.uint8)


def prepare(codes,visible,number):
    if (codes.dtype != np.uint8 or codes.shape != visible.shape or visible.ndim!=2
            or number.shape!=(len(codes),) or not np.issubdtype(number.dtype,np.integer)
            or not ((number>=1)&(number<=visible.sum(1))).all()):
        raise ValueError("Invalid public board or number")
    # Callers use cards sorted lexically, so equal bytes break ties by spelling.
    scores=np.where(visible,codes.astype(np.int16),-1)
    order=np.argsort(-scores,axis=1,kind="stable")
    scores=np.take_along_axis(scores,order,axis=1)
    size=number.max()
    weight=np.where(scores>=0,np.exp((scores-scores[:,:1])/16),0.)
    # For every suffix, E[k] is the sum of products over all k-subsets.
    # Including the highest card contributes w_i * E[k-1] of the tail.
    e=np.zeros((len(scores),size+1))
    e[:,0]=1
    probs=np.zeros((len(scores),size))
    for j in reversed(range(scores.shape[1])):
        added=e[:,:-1]*weight[:,j,None]
        e[:,1:]+=added
        if j<size:
            i=np.flatnonzero(number>j)
            n=number[i]-j
            probs[i,j]=added[i,n-1]/e[i,n]
    assert np.isfinite(probs).all() and (probs>=0).all() and (probs<=1).all()
    if size>1:
        probs[:,1:]=np.minimum.accumulate(probs[:,1:],axis=1)
    return order,probs


def cutoff(x,n):
    if n<=0 or len(x)==0:
        return 2.
    if n>=len(x):
        return 0.
    z=np.sort(x)
    return float((z[-n-1]+z[-n])/2)


def calibrate(prob,number,planned,proportion=1.):
    # The donor is the original bot's *planned*, never its actual, pick count.
    assert (planned<=number).all() and (planned>=0).all()
    first=cutoff(prob[:,0],int(np.count_nonzero(planned)))
    later=(prob[:,0,None]>=first)&(np.arange(1,prob.shape[1])[None,:]<number[:,None])
    budget=round(proportion*np.maximum(0,planned-1).sum())
    return dict(first=first,later=cutoff(prob[:,1:][later],budget))


def decide(prob,number,thresholds):
    passed=prob>=thresholds["later"]
    passed[:,0]=prob[:,0]>=thresholds["first"]
    keep=(np.arange(prob.shape[1])[None,:]<number[:,None]) & passed
    return np.logical_and.accumulate(keep,axis=1).sum(1)


def verify():
    from itertools import combinations
    rng=np.random.default_rng(116)
    for count in range(1,8):
        codes=rng.integers(10,230,size=(8,count),dtype="u1")
        n=np.minimum(count,np.arange(len(codes))+1)
        order,confidence=prepare(codes,np.ones_like(codes,dtype=bool),n)
        for i,k in enumerate(n):
            values=codes[i,order[i]].astype(float)
            running=1.
            for j in range(k):
                denom=incl=0.
                for part in combinations(range(j,count),k-j):
                    w=np.exp(values[list(part)].sum()/16)
                    denom+=w
                    if j in part:
                        incl+=w
                running=incl/denom if j==0 else min(running,incl/denom)
                assert abs(running-confidence[i,j])<1e-10
                if j==0:
                    running=1.
        assert np.array_equal(decide(confidence,n,dict(first=0,later=0)),n)
        assert not decide(confidence,n,dict(first=2,later=0)).any()
    assert encode(np.array([-6.,-5.,0.,11.,30.])).tolist()==[0,0,80,255,255]


if __name__=="__main__":
    verify()
    print("All conditional subset probabilities match enumeration.")
