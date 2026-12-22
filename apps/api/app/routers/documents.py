from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, Form
from sqlalchemy.orm import Session
from sqlalchemy import select
from pypdf import PdfReader
from app.core.db import get_db
from app.core.security import get_current_user
from app.models.models import User, Document
from app.models.schemas import DocumentOut

router = APIRouter(prefix="/api/documents", tags=["documents"])


@router.post("/upload", response_model=DocumentOut)
async def upload_document(
    file: UploadFile = File(...),
    doc_type: str = Form("otro"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not file.filename.lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Solo se permiten PDFs en el MVP")
    content = await file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Archivo demasiado grande (m?x 5MB)")
    text = ""
    try:
        import io
        reader = PdfReader(io.BytesIO(content))
        pages = []
        for page in reader.pages[:10]:
            pages.append(page.extract_text() or "")
        text = "\n".join(pages).strip()
    except Exception:
        text = ""

    doc = Document(
        user_id=current_user.id,
        filename=file.filename,
        doc_type=(doc_type or "otro")[:50],
        extracted_text=text[:20000] if text else None,
        status="processed" if text else "uploaded_no_text",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


@router.get("", response_model=list[DocumentOut])
def list_documents(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = db.execute(select(Document).where(Document.user_id == current_user.id).order_by(Document.created_at.desc()).limit(50)).scalars().all()
    return rows


@router.get("/{document_id}", response_model=DocumentOut)
def get_document(document_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    doc = db.execute(select(Document).where(Document.id == document_id, Document.user_id == current_user.id)).scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento no encontrado")
    return doc
