import { useEffect, useState } from 'react'
import farmImage from '../images/FarmLabour.png'
import { getUserVendorTypes, VENDOR_TYPES } from './common/vendorTypes.js'
import {
  AUTH_CHANGE_EVENT,
  getCurrentUser,
  initAuthSession,
  logoutUser,
  setCurrentUser,
} from '../../services/authSession.js'
import { uploadImage, userApi } from '../../services/api.js'

function getLocation(user) {
  return [user.village, user.mandal, user.district, user.state]
    .filter(Boolean)
    .join(', ')
}

export default function ProfilePage() {
  const [initialProfile] = useState(() => {
    try {
      const savedUser = getCurrentUser()
      return { user: savedUser || null, message: '' }
    } catch (error) {
      console.error('Could not read the saved profile.', error)
      return {
        user: null,
        message: 'Unable to load your profile. Please try signing in again.',
      }
    }
  })
  const [user, setUser] = useState(initialProfile.user)
  const [isDeletePromptOpen, setIsDeletePromptOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [profileDraft, setProfileDraft] = useState({})
  const [message, setMessage] = useState(initialProfile.message)

  useEffect(() => {
    if (!message) return undefined

    const timeoutId = window.setTimeout(() => setMessage(''), 3500)
    return () => window.clearTimeout(timeoutId)
  }, [message])

  useEffect(() => {
    let active = true
    const syncUser = (event) => {
      if (!active) return
      setUser(event?.detail?.user ?? event?.detail ?? getCurrentUser())
    }

    window.addEventListener(AUTH_CHANGE_EVENT, syncUser)
    initAuthSession().then((currentUser) => {
      if (active) setUser(currentUser)
    })

    return () => {
      active = false
      window.removeEventListener(AUTH_CHANGE_EVENT, syncUser)
    }
  }, [])

  function endSession(destination) {
    logoutUser().finally(() => {
      window.location.assign(destination)
    })
  }

  function startEditing() {
    setProfileDraft({
      fullName: user?.fullName || user?.name || '',
      businessName: user?.businessName || user?.companyName || '',
      email: user?.email || '',
      state: user?.state || '',
      district: user?.district || '',
      mandal: user?.mandal || '',
      village: user?.village || '',
      vendorTypes: getUserVendorTypes(user),
    })
    setMessage('')
    setIsEditing(true)
  }

  async function saveProfile(event) {
    event.preventDefault()

    try {
      if (user?.role === 'Vendor' && profileDraft.vendorTypes.length === 0) {
        setMessage('Select at least one vendor business type.')
        return
      }

      const currentVendorTypes = getUserVendorTypes(user)
      const newlyAddedVendorTypes = profileDraft.vendorTypes.filter(
        (vendorType) => !currentVendorTypes.includes(vendorType),
      )
      const newlyAddedVendorType = newlyAddedVendorTypes[newlyAddedVendorTypes.length - 1]
      const updatedUser = {
        ...user,
        ...profileDraft,
        ...(user?.role === 'Vendor'
          ? {
              vendorTypes: profileDraft.vendorTypes,
              vendorType: newlyAddedVendorType ||
                (profileDraft.vendorTypes.includes(user.vendorType)
                  ? user.vendorType
                  : profileDraft.vendorTypes[0]),
            }
          : {}),
      }
      setIsSavingProfile(true)
      if (user?.mobile) {
        await userApi.updateProfile(user.mobile, {
          ...profileDraft,
          ...(user?.role === 'Vendor'
            ? {
                vendorType: updatedUser.vendorType,
                vendorTypes: profileDraft.vendorTypes,
              }
            : {}),
        })
      }
      setCurrentUser(updatedUser)
      setUser(updatedUser)
      setIsEditing(false)
      setMessage('Your profile has been updated.')
    } catch (error) {
      console.error('Could not save the profile changes.', error)
      setMessage('Unable to save your profile. Please try again.')
    } finally {
      setIsSavingProfile(false)
    }
  }

  async function handleImageChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setMessage('Choose an image file to update your profile photo.')
      return
    }

    if (file.size > 1024 * 1024) {
      setMessage('Choose an image smaller than 1 MB.')
      return
    }

    try {
      setIsSavingProfile(true)
      if (!user?.mobile) {
        throw new Error('Account mobile number is missing.')
      }
      const profileImage = await uploadImage(file)
      const response = await userApi.updateProfile(user.mobile, { profileImage })
      const updatedUser = response?.data || { ...user, profileImage }
      setCurrentUser(updatedUser)
      setUser(updatedUser)
      setMessage('Your profile photo has been updated.')
    } catch (error) {
      console.error('Could not save the profile photo.', error)
      setMessage(error?.message || 'Unable to save the profile photo. Please choose a smaller image.')
    } finally {
      setIsSavingProfile(false)
    }
  }

  const name = user?.fullName || user?.name || 'Your Profile'
  const companyName = user?.businessName || user?.companyName
  const location = user ? getLocation(user) : ''
  const mobile = user?.mobile ? `+91 ${user.mobile}` : 'Not provided'

  return (
    <main className="mx-auto min-h-[calc(100vh-76px)] w-full max-w-[1000px] px-5 py-10 max-[760px]:min-h-[calc(100vh-110px)] max-[760px]:px-4 max-[760px]:py-7">
      <section className="overflow-hidden rounded-2xl border border-[#e1e9e2] bg-white shadow-[0_8px_24px_rgba(27,45,65,0.08)]">
        <div
          className="flex min-h-[190px] flex-col items-center justify-center bg-cover bg-center px-5 py-8 text-center"
          style={{
            backgroundImage: `linear-gradient(rgba(18, 59, 34, 0.3), rgba(18, 59, 34, 0.45)), url("${farmImage}")`,
          }}
        >
          <p className="text-3xl font-bold text-white drop-shadow sm:text-4xl">
            My Profile
          </p>
          <p className="mt-2 text-sm font-medium text-white drop-shadow sm:text-base">
            Manage your personal information
          </p>
          <span aria-hidden="true" className="mt-3 h-1 w-12 rounded-full bg-[#b8e889]" />
        </div>

        <div className="grid gap-6 bg-gradient-to-br from-white via-white to-[#f0f9e9] p-6 sm:grid-cols-[145px_1fr] sm:gap-8 sm:p-8">
          <div className="flex flex-col items-center justify-start gap-3 border-b border-[#e1e9e2] pb-5 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-8">
            <div className="relative">
              {user?.profileImage ? (
                <img
                  alt={`${name} profile`}
                  className="h-28 w-28 rounded-full border-4 border-white object-cover shadow-md"
                  src={user.profileImage}
                />
              ) : (
                <div
                  aria-label={`${name} profile`}
                  className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-white bg-[#e8f5e9] text-4xl font-bold text-[#267444] shadow-md"
                >
                  {name.charAt(0).toUpperCase()}
                </div>
              )}
              <label className="absolute bottom-0 right-0 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-[#087b2d] text-white shadow transition hover:bg-[#066323] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-green-700">
                <span className="sr-only">Add or change profile photo</span>
                <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 7h3l1.5-2h7L17 7h3v12H4z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
                <input
                  accept="image/*"
                  className="sr-only"
                  onChange={handleImageChange}
                  type="file"
                />
              </label>
            </div>
            <span className="text-xs font-medium text-[#68766c]">Add photo</span>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-[#183b27]">{name}</h1>
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#e8f7e9] px-3 py-1 text-sm font-semibold text-[#267444]">
                  <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 21V11m0 5c-5 0-8-3-8-8 5 0 8 3 8 8Zm0-3c0-5 3-8 8-8 0 5-3 8-8 8Z" />
                  </svg>
                  {user?.role || 'Member'}
                </span>
              </div>
              {!isEditing && (
                <button
                  className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#087b2d] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#066323] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700 disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={startEditing}
                  disabled={!user}
                  type="button"
                >
                  <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z" />
                  </svg>
                  Edit Profile
                </button>
              )}
            </div>

            {isEditing ? (
              <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={saveProfile}>
                {[
                  ['fullName', 'Full name'],
                  ...(user?.role === 'Vendor' ? [['businessName', 'Company name']] : []),
                  ['email', 'Email'],
                  ['village', 'Village'],
                  ['mandal', 'Mandal'],
                  ['district', 'District'],
                  ['state', 'State'],
                ].map(([field, label]) => (
                  <label className="text-sm font-medium text-[#405247]" key={field}>
                    {label}
                    <input
                      className="mt-1 block w-full rounded-lg border border-[#d6dfd7] px-3 py-2 text-[#26352a] outline-none focus:border-[#39895b] focus:ring-2 focus:ring-[#39895b]/20"
                      onChange={(event) =>
                        setProfileDraft((current) => ({
                          ...current,
                          [field]: event.target.value,
                        }))
                      }
                      required={field === 'fullName'}
                      type={field === 'email' ? 'email' : 'text'}
                      value={profileDraft[field] || ''}
                    />
                  </label>
                ))}
                {user?.role === 'Vendor' && (
                  <fieldset className="sm:col-span-2">
                    <legend className="text-sm font-semibold text-[#405247]">
                      Vendor business types
                    </legend>
                    <p className="mt-1 text-xs text-[#68766c]">
                      Choose every type of business you provide. Each selected type will have its own vendor page.
                    </p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {VENDOR_TYPES.map((vendorType) => (
                        <label
                          className="flex items-start gap-2 rounded-lg border border-[#e1e9e2] px-3 py-2 text-sm text-[#405247]"
                          key={vendorType}
                        >
                          <input
                            checked={profileDraft.vendorTypes.includes(vendorType)}
                            className="mt-0.5 accent-[#267444]"
                            onChange={(event) =>
                              setProfileDraft((current) => ({
                                ...current,
                                vendorTypes: event.target.checked
                                  ? [...current.vendorTypes, vendorType]
                                  : current.vendorTypes.filter((type) => type !== vendorType),
                              }))
                            }
                            type="checkbox"
                          />
                          {vendorType}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                <div className="flex flex-wrap gap-3 sm:col-span-2">
                  <button
                    className="rounded-lg bg-[#2e7950] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#24633f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7950] disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={isSavingProfile}
                    type="submit"
                  >
                    {isSavingProfile ? 'Saving...' : 'Save changes'}
                  </button>
                  <button
                    className="rounded-lg border border-[#d6dfd7] px-4 py-2 text-sm font-semibold text-[#405247] transition hover:bg-[#f5f8f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7950]"
                    onClick={() => setIsEditing(false)}
                    type="button"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
            <>
            <dl className="mt-5 grid gap-4 text-sm text-[#26352a] sm:grid-cols-2">
              <div className="flex items-center gap-3">
                <svg aria-hidden="true" className="h-5 w-5 shrink-0 text-[#39895b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M5 4h3l2 5-2 1.5a15 15 0 0 0 5.5 5.5L15 14l5 2v3c0 1.1-.9 2-2 2C10 21 3 14 3 6c0-1.1.9-2 2-2Z" />
                </svg>
                <div>
                  <dt className="sr-only">Phone</dt>
                  <dd>{mobile}</dd>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <svg aria-hidden="true" className="h-5 w-5 shrink-0 text-[#39895b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m4 7 8 6 8-6" />
                </svg>
                <div>
                  <dt className="sr-only">Email</dt>
                  <dd>{user?.email || 'Email not provided'}</dd>
                </div>
              </div>
              {user?.role === 'Vendor' && companyName && (
                <div className="flex items-center gap-3 sm:col-span-2">
                  <div>
                    <dt className="text-xs font-medium text-[#68766c]">Company name</dt>
                    <dd className="mt-0.5 font-semibold">{companyName}</dd>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-3 sm:col-span-2">
                <svg aria-hidden="true" className="h-5 w-5 shrink-0 text-[#39895b]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
                  <circle cx="12" cy="10" r="2.5" />
                </svg>
                <div>
                  <dt className="sr-only">Location</dt>
                  <dd>{location || 'Location not provided'}</dd>
                </div>
              </div>
            </dl>
            {user?.role === 'Vendor' && (
              <div className="mt-5">
                <h2 className="text-sm font-semibold text-[#405247]">Vendor business types</h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  {getUserVendorTypes(user).map((vendorType) => (
                    <span
                      className="rounded-full bg-[#e8f7e9] px-3 py-1 text-xs font-semibold text-[#267444]"
                      key={vendorType}
                    >
                      {vendorType}
                    </span>
                  ))}
                </div>
              </div>
            )}
            </>
            )}
          </div>
        </div>
      </section>

      <section aria-label="Account options" className="mt-6 rounded-2xl border border-[#e1e9e2] bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-[#183b27]">Account</h2>
        <p className="mt-1 text-sm text-[#68766c]">
          Manage your Raithanna account on this device.
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#d99b9b] px-5 py-2.5 text-sm font-semibold text-[#a12d2d] transition hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
            onClick={() => {
              setIsDeletePromptOpen((isOpen) => !isOpen)
              setMessage('')
            }}
            type="button"
          >
            Delete my account
          </button>
        </div>

        {isDeletePromptOpen && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="font-semibold text-[#8f2525]">Delete your account?</p>
            <p className="mt-1 text-sm leading-6 text-[#704343]">
              This removes your saved profile and signs you out on this device.
              This action cannot be undone.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                className="rounded-lg bg-[#a12d2d] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#842323] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-60"
                disabled={isSavingProfile}
                onClick={async () => {
                  try {
                    setIsSavingProfile(true)
                    await userApi.deleteOwnProfile()
                    endSession('/register')
                  } catch (error) {
                    console.error('Could not delete account.', error)
                    setMessage(error?.message || 'Unable to delete your account right now. Please try again.')
                  } finally {
                    setIsSavingProfile(false)
                  }
                }}
                type="button"
              >
                {isSavingProfile ? 'Deleting...' : 'Confirm delete'}
              </button>
              <button
                className="rounded-lg border border-[#d7b4b4] bg-white px-4 py-2 text-sm font-semibold text-[#704343] transition hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                onClick={() => setIsDeletePromptOpen(false)}
                type="button"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

      </section>
      {message && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-3 text-sm shadow-lg ${
            message === 'Your profile has been updated.' ||
            message === 'Your profile photo has been updated.'
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
          role={
            message === 'Your profile has been updated.' ||
            message === 'Your profile photo has been updated.'
              ? 'status'
              : 'alert'
          }
        >
          {message}
        </div>
      )}
    </main>
  )
}
