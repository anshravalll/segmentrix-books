from fastapi import APIRouter, Depends
from sqlmodel import Session

from ..db import get_session
from ..schemas import BusinessIn, BusinessOut
from ..services import get_business

router = APIRouter(prefix="/api/business", tags=["business"])


@router.get("", response_model=BusinessOut)
def read_business(session: Session = Depends(get_session)):
    return get_business(session)


@router.put("", response_model=BusinessOut)
def update_business(data: BusinessIn, session: Session = Depends(get_session)):
    biz = get_business(session)
    for key, value in data.model_dump().items():
        setattr(biz, key, value)
    session.add(biz)
    session.commit()
    session.refresh(biz)
    return biz
