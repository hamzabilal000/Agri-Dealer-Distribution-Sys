import { useState, useEffect, useCallback } from 'react'
import api, { ONE_MINUTE } from '../services/api.js'
import { useDebounced } from '../utils/useDebounced.js'
import ListLoading from '../components/ListLoading.jsx'
import { useFormId, savedText, notSavedText } from '../utils/useFormId.js'
import toast from 'react-hot-toast'
import Modal from '../components/Modal.jsx'
import ConfirmModal from '../components/ConfirmModal.jsx'
import { HiOutlinePlus, HiOutlineSearch, HiOutlinePencil, HiOutlineTrash, HiOutlineX, HiOutlineUpload, HiOutlineDocumentText } from 'react-icons/hi'

const emptyForm = { name: '', dealershipDetails: '', contactPerson: '', phone: '', email: '', address: '', ntnNumber: '', notes: '' }

export default function Companies() {
  const [companies, setCompanies] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const find = useDebounced(search)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const companyId = useFormId()
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [uploadModal, setUploadModal] = useState(null)
  const [uploadType, setUploadType] = useState('documents')
  const [files, setFiles] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const fetchCompanies = useCallback(async () => {
    try {
      const { data } = await api.get('/companies', { params: { search: find } })
      setCompanies(data.companies)
    } catch { toast.error('Failed to load companies') }
    finally { setLoading(false) }
  }, [find])

  useEffect(() => { fetchCompanies() }, [fetchCompanies])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name) return toast.error('Company name is required')
    setSaving(true)
    try {
      if (editing) {
        await api.put(`/companies/${editing}`, form)
        toast.success('Company updated')
      } else {
        const { data } = await api.post('/companies', { ...form, requestId: companyId.get() }, ONE_MINUTE)
        toast.success(savedText(data, 'Company added'))
      }
      setShowModal(false); setForm(emptyForm); setEditing(null); fetchCompanies()
    } catch (err) { toast.error(editing ? err.response?.data?.message || 'Error saving company' : notSavedText(err)) }
    finally { setSaving(false) }
  }

  const handleEdit = (c) => { setForm({ name: c.name, dealershipDetails: c.dealershipDetails || '', contactPerson: c.contactPerson || '', phone: c.phone || '', email: c.email || '', address: c.address || '', ntnNumber: c.ntnNumber || '', notes: c.notes || '' }); setEditing(c._id); setShowModal(true) }

  const handleDelete = async () => {
    await api.delete(`/companies/${deleteTarget._id}`, ONE_MINUTE); toast.success('Company deleted'); fetchCompanies()
  }

  const handleUpload = async (e) => {
    e.preventDefault()
    if (!files?.length) return toast.error('Select files')
    const fd = new FormData()
    for (const f of files) fd.append('files', f)
    fd.append('uploadType', uploadType)
    try {
      await api.post(`/companies/${uploadModal}/upload`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      toast.success('Files uploaded'); setUploadModal(null); setFiles(null); fetchCompanies()
    } catch { toast.error('Upload failed') }
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gv-text">Companies</h1>
          <p className="text-sm text-gv-muted">Manage companies & dealerships</p>
        </div>
        <button onClick={() => { companyId.renew(); setForm(emptyForm); setEditing(null); setShowModal(true) }} className="inline-flex items-center gap-2 px-5 py-2.5 bg-gv-primary text-white rounded-xl font-semibold text-sm hover:bg-gv-primary-dark transition-colors shadow-lg shadow-gv-primary/20">
          <HiOutlinePlus className="w-5 h-5" /> Add Company
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gv-muted" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search companies..." className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-gv-border bg-white focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent text-sm" />
      </div>

      {/* Table */}
      {loading ? (
        <ListLoading />
      ) : companies.length === 0 ? (
        <div className="bg-white rounded-xl border border-gv-border p-12 text-center"><p className="text-gv-muted">No companies found. Add your first company.</p></div>
      ) : (
        <div className="bg-white rounded-xl border border-gv-border overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gv-bg/50">
                <tr>
                  {['Company', 'Contact', 'Phone', 'Email', 'NTN', 'Files', 'Actions'].map(h => (
                    <th key={h} className="text-left px-5 py-3 font-semibold text-gv-muted text-xs uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gv-border">
                {companies.map((c) => (
                  <tr key={c._id} className="hover:bg-gv-bg/30 transition-colors">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-gv-text">{c.name}</p>
                      {c.dealershipDetails && <p className="text-xs text-gv-muted mt-0.5">{c.dealershipDetails}</p>}
                    </td>
                    <td className="px-5 py-3.5 text-gv-muted">{c.contactPerson || '—'}</td>
                    <td className="px-5 py-3.5 text-gv-muted">{c.phone || '—'}</td>
                    <td className="px-5 py-3.5 text-gv-muted">{c.email || '—'}</td>
                    <td className="px-5 py-3.5 text-gv-muted">{c.ntnNumber || '—'}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-gv-muted">{(c.documents?.length || 0) + (c.images?.length || 0) + (c.agreements?.length || 0)} files</span>
                        <button onClick={() => setUploadModal(c._id)} className="p-1.5 rounded-lg hover:bg-gv-bg text-gv-accent transition-colors" title="Upload"><HiOutlineUpload className="w-4 h-4" /></button>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1">
                        <button title="Edit" onClick={() => handleEdit(c)} className="p-2 rounded-lg hover:bg-blue-50 text-blue-600 transition-colors"><HiOutlinePencil className="w-4 h-4" /></button>
                        <button title="Delete" onClick={() => setDeleteTarget(c)} className="p-2 rounded-lg hover:bg-red-50 text-red-500 transition-colors"><HiOutlineTrash className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={showModal} onClose={() => setShowModal(false)} size="lg">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border">
              <h2 className="text-lg font-bold text-gv-text">{editing ? 'Edit Company' : 'Add Company'}</h2>
              <button onClick={() => setShowModal(false)} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { key: 'name', label: 'Company Name *', type: 'text' },
                  { key: 'dealershipDetails', label: 'Dealership Details', type: 'text' },
                  { key: 'contactPerson', label: 'Contact Person', type: 'text' },
                  { key: 'phone', label: 'Phone', type: 'text' },
                  { key: 'email', label: 'Email', type: 'email' },
                  { key: 'ntnNumber', label: 'NTN / Registration #', type: 'text' },
                ].map(f => (
                  <div key={f.key}>
                    <label className="block text-xs font-semibold text-gv-text mb-1.5">{f.label}</label>
                    <input type={f.type} value={form[f.key]} onChange={e => setForm({ ...form, [f.key]: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent" />
                  </div>
                ))}
              </div>
              <div>
                <label className="block text-xs font-semibold text-gv-text mb-1.5">Address</label>
                <input type="text" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gv-text mb-1.5">Notes</label>
                <textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} rows={3} className="w-full px-3.5 py-2.5 rounded-lg border border-gv-border bg-gv-bg/30 text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30 focus:border-gv-accent resize-none" />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold hover:bg-gv-bg transition-colors">Cancel</button>
                <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-lg bg-gv-primary text-white text-sm font-semibold hover:bg-gv-primary-dark disabled:opacity-50 transition-colors">{saving ? 'Saving...' : editing ? 'Update' : 'Add Company'}</button>
              </div>
            </form>
      </Modal>

      <Modal open={!!uploadModal} onClose={() => setUploadModal(null)} size="md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gv-border">
              <h2 className="text-lg font-bold text-gv-text">Upload Files</h2>
              <button onClick={() => setUploadModal(null)} className="p-2 rounded-lg hover:bg-gv-bg"><HiOutlineX className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleUpload} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gv-text mb-1.5">File Type</label>
                <select value={uploadType} onChange={e => setUploadType(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-gv-border text-sm focus:outline-none focus:ring-2 focus:ring-gv-accent/30">
                  <option value="documents">Documents</option>
                  <option value="images">Images</option>
                  <option value="agreements">Agreements</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gv-text mb-1.5">Select Files</label>
                <input type="file" multiple onChange={e => setFiles(e.target.files)} className="w-full text-sm file:mr-3 file:px-4 file:py-2 file:rounded-lg file:border-0 file:bg-gv-primary file:text-white file:font-semibold file:text-xs hover:file:bg-gv-primary-dark file:cursor-pointer" />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setUploadModal(null)} className="px-5 py-2.5 rounded-lg border border-gv-border text-sm font-semibold hover:bg-gv-bg">Cancel</button>
                <button type="submit" className="px-6 py-2.5 rounded-lg bg-gv-primary text-white text-sm font-semibold hover:bg-gv-primary-dark">Upload</button>
              </div>
            </form>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        typeText="DELETE"
        title={`Delete company "${deleteTarget?.name}"?`}
        message="This company will be hidden from your lists. Old bills will stay."
      />
    </div>
  )
}
