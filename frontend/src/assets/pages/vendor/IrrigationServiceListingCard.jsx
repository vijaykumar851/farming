import { CheckCircle2, MapPin, ShieldCheck } from 'lucide-react'
import { IRRIGATION_SERVICE_IMAGE_URL } from '../../../services/irrigationServices.js'

function getIrrigationServiceImage(item) {
  return item.imageUrl || IRRIGATION_SERVICE_IMAGE_URL
}

export function IrrigationServiceListingCard({ item, footer, sourceLabel }) {
  return (
    <div className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#e0ece2] bg-white shadow-xs transition-all hover:shadow-md">
      <div>
        <div className="relative h-44 w-full overflow-hidden bg-slate-100">
          <img
            src={getIrrigationServiceImage(item)}
            alt={item.serviceName}
            className="w-full h-full object-cover"
            onError={(event) => {
              event.currentTarget.onerror = null
              event.currentTarget.src = IRRIGATION_SERVICE_IMAGE_URL
            }}
          />
          {sourceLabel && (
            <span className="absolute right-2.5 top-2.5 rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-semibold text-sky-800 shadow-xs">
              Posted by {sourceLabel}
            </span>
          )}
        </div>

        <div className="p-4 space-y-3">
          <h4 className="text-base font-bold text-gray-900 leading-snug">
            {item.serviceName}
          </h4>
          <p className="-mt-2 text-xs text-gray-500">
            {item.serviceType || 'Irrigation'} · Micro-Irrigation &amp; Water Treatment
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
            <div>
              <span className="text-xs text-gray-500 block">Pricing Basis</span>
              <span className="text-base font-extrabold text-emerald-900">
                {item.basePrice ? `₹${Number(item.basePrice).toLocaleString('en-IN')}` : item.priceOrQuotation}
              </span>
            </div>
            {item.installationCharges > 0 && (
              <span className="whitespace-normal break-words rounded-md border border-emerald-200 bg-white px-2 py-1 text-xs font-semibold text-emerald-700">
                Install: ₹{item.installationCharges}
              </span>
            )}
          </div>
          {item.equipmentOffered && (
            <div className="text-xs text-gray-600">
              <strong>Equipment / Parts:</strong> {item.equipmentOffered}
            </div>
          )}
          {item.warrantyPeriod && (
            <div className="flex items-start gap-1 text-xs text-gray-600">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>Warranty: {item.warrantyPeriod}</span>
            </div>
          )}
          <div className="space-y-1 text-xs text-gray-500 pt-1">
            <div className="flex items-center">
              <MapPin className="w-3.5 h-3.5 mr-1 text-emerald-600 shrink-0" />
              <span>Coverage: {item.serviceCoverage || 'Full Mandal'}</span>
            </div>
            <div className="flex items-center">
              <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600 shrink-0" />
              <span>Ready for dispatch & installation</span>
            </div>
          </div>
          {item.description && (
            <p className="whitespace-pre-wrap break-words rounded-lg border border-gray-100 bg-gray-50 p-2.5 text-xs text-gray-600">
              {item.description}
            </p>
          )}
        </div>
      </div>
      {footer}
    </div>
  )
}
